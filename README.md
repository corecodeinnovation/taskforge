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
- [ ] Prioridades por cola/job
- [ ] Reintentos con backoff + jitter
- [ ] Dead Letter Queue + alerta
- [ ] Cron y delayed jobs
- [ ] Estados consultables + Bull Board
- [ ] Progress reporting
