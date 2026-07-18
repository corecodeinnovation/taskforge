<div align="center">

# ⚙️ taskforge

**Procesamiento asíncrono: encola tareas pesadas y las procesa con workers escalables.**

![Tier](https://img.shields.io/badge/tier-2-0B5FFF)
![BullMQ](https://img.shields.io/badge/BullMQ-Redis-DC382D)
![License](https://img.shields.io/badge/license-MIT-green)

Parte del portfolio técnico de Core Code Innovation.

</div>

---

## Qué es
Sistema de colas sobre BullMQ + Redis. La API encola y responde con un job id;
los workers (procesos separados, escalables) procesan con **prioridades**,
**reintentos con backoff + jitter**, **DLQ**, **cron/delayed jobs**, ciclo de
**estados** consultable y **graceful shutdown**.

## Quickstart
```bash
cp .env.example .env
docker compose up --build --scale worker=3
```

Encolar un trabajo (la API responde de inmediato; el worker lo procesa aparte):
```bash
curl -X POST http://localhost:3005/jobs \
  -H 'Content-Type: application/json' \
  -d '{"name": "demo", "payload": {"steps": 3}, "idempotencyKey": "demo-1"}'
# → 202 {"jobId":"demo-1","queue":"heavy","state":"queued"}

curl http://localhost:3005/jobs/demo-1
# → {"jobId":"demo-1","name":"demo","state":"completed","result":{...}}
```

`idempotencyKey` es opcional: la misma clave produce el mismo job, por lo que
reenviar la petición no duplica el trabajo.

## Prioridades
Por **job**: `priority` en el body (1–10, **1 = más urgente**, semántica nativa
de BullMQ). Por **cola**: cada cola declara la prioridad default de sus jobs en
`src/queues/queues.config.ts` (`heavy` → 5); aplica cuando el job no trae la suya.

```bash
curl -X POST http://localhost:3005/jobs \
  -H 'Content-Type: application/json' \
  -d '{"name": "urgente", "priority": 1, "payload": {"steps": 2}}'
```

Con los workers saturados, los jobs `priority: 1` adelantan a los default (5)
y a los de baja prioridad (10) aunque hayan llegado después.

## Programados: delayed y cron
**Delayed**: `delayMs` en el body pospone el job (estado `delayed` hasta vencer).

```bash
curl -X POST http://localhost:3005/jobs \
  -H 'Content-Type: application/json' \
  -d '{"name": "recordatorio", "delayMs": 60000, "payload": {"steps": 1}}'
```

**Cron**: schedules recurrentes (Job Schedulers de BullMQ) con `pattern` cron
(5 o 6 campos, con segundos) o `everyMs` como intervalo fijo — excluyentes.
El `PUT` es idempotente: el mismo id actualiza el schedule, no lo duplica.

```bash
# cada día a las 03:00
curl -X PUT http://localhost:3005/schedules/reporte-diario \
  -H 'Content-Type: application/json' \
  -d '{"name": "reporte", "pattern": "0 3 * * *", "payload": {"steps": 2}}'

curl http://localhost:3005/schedules              # listar (incluye próximo tick)
curl -X DELETE http://localhost:3005/schedules/reporte-diario
```

## Estados e histórico
Redis manda en el estado vivo; **Postgres guarda el histórico consultable**,
que sobrevive a la limpieza de BullMQ y a caídas del broker. La API escribe el
registro al encolar y cada worker persiste las transiciones de los jobs que
procesa (`active`, `completed`, fallo con reintento pendiente → `delayed`,
fallo final → `failed`, `dlq`).

```bash
# histórico con filtros y paginación (state, name, limit, offset)
curl 'http://localhost:3005/jobs?state=dlq&limit=10'
# → {"total":1,"limit":10,"offset":0,"items":[{"jobId":"doomed-1","state":"dlq",
#     "attemptsMade":3,"failedReason":"...","finishedAt":"..."}]}
```

`GET /jobs/:id` responde desde Redis mientras el job vive ahí y cae al
histórico de Postgres cuando ya no está. Las migraciones (`prisma migrate
deploy`) corren solas al levantar el compose.

## Autenticación
Todos los endpoints exigen un **JWT Bearer** emitido por el auth-service del
ecosistema (flujo `client_credentials` para servicios), validado **offline**
contra su JWKS (RS256) — verificar no llama al auth-service por request.
Autorización por scopes OAuth2:

| Scope | Endpoints |
|---|---|
| `taskforge:enqueue` | `POST /jobs` |
| `taskforge:read` | `GET /jobs`, `GET /jobs/:id`, `GET /schedules` |
| `taskforge:schedules` | `PUT/DELETE /schedules/:id` |

Config por env: `AUTH_JWKS_URL`, `AUTH_ISSUER`, `AUTH_AUDIENCE`. Sin auth-service
a mano (dev standalone): `AUTH_DISABLED=true` explícito — sin configuración la
API no arranca (fail-closed). El Bull Board no lleva auth: es interno/VPN.

```bash
TOKEN=$(curl -s -X POST http://auth-host/oauth/token \
  -d grant_type=client_credentials -d client_id=... -d client_secret=... \
  | jq -r .access_token)
curl -H "Authorization: Bearer $TOKEN" http://localhost:3005/jobs
```

## Progress y graceful shutdown
Los jobs largos reportan progreso por paso (0–100), visible en vivo:

```bash
curl http://localhost:3005/jobs/<jobId>
# → {"jobId":"...","state":"active","progress":60,...}
```

Ante `SIGTERM` (redeploy, `docker compose stop`), el worker deja de tomar
jobs, **termina el que tiene en curso**, cierra colas y Postgres, y recién
ahí muere — ningún job se pierde. El `stop_grace_period` del compose (30s)
da el margen para eso antes del `SIGKILL`.

## Bull Board
UI de colas en `http://localhost:3006` (servicio propio del compose, pensado
para uso interno / tras VPN — sin auth). Muestra `heavy` y `dlq` en vivo:
jobs por estado, payloads, reintentos y errores.

## Reintentos y Dead Letter Queue
Cada job se reintenta hasta `JOB_ATTEMPTS` veces con **backoff exponencial +
full jitter** (`random(0, min(base·2ⁿ⁻¹, max))`), configurable por env:

```bash
JOB_ATTEMPTS=3        # intentos totales
BACKOFF_BASE_MS=1000  # base de la ventana exponencial
BACKOFF_MAX_MS=30000  # techo de la ventana
```

Al agotarse los intentos, el worker copia el job a la cola `dlq` con el
contexto del fallo (payload, motivo, intentos) y dispara una alerta webhook a
`ops-notify-bot` (`OPS_NOTIFY_WEBHOOK_URL`, best-effort). El estado se refleja
en la API:

```bash
curl -X POST http://localhost:3005/jobs \
  -H 'Content-Type: application/json' \
  -d '{"name": "doomed", "payload": {"fail": true}}'

curl http://localhost:3005/jobs/<jobId>
# → {"jobId":"...","name":"doomed","state":"dlq","result":null}
```

## Arquitectura
```
src/
├── main.ts        # API: encola y responde con jobId. No procesa.
├── worker.ts      # Worker: proceso separado, escalable (--scale worker=N).
├── queues/        # Definición de colas (broker: Redis).
└── jobs/          # Endpoints de encolado + processors (lógica de cada job).
```

## Features
- [x] API de encolado (responde job id)
- [x] Workers escalables
- [x] Prioridades por cola/job
- [x] Reintentos con backoff + jitter
- [x] Dead Letter Queue + alerta
- [x] Cron y delayed jobs
- [x] Estados consultables (histórico en Postgres)
- [x] Bull Board
- [x] Progress reporting + graceful shutdown
- [x] Auth JWT (JWKS + scopes, vía auth-service del ecosistema)
