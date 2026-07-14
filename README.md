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

## Features
- [ ] API de encolado (responde job id)
- [ ] Workers escalables
- [ ] Prioridades por cola/job
- [ ] Reintentos con backoff + jitter
- [ ] Dead Letter Queue + alerta
- [ ] Cron y delayed jobs
- [ ] Estados consultables + Bull Board
- [ ] Progress reporting

Ver `docs/deep-dives/reintentos-backoff.md`.
