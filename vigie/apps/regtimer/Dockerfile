# regtimer — image minimale, sans dépendance (stdlib). Non-root.
FROM python:3.12-slim

RUN useradd --no-create-home --uid 10001 regtimer
WORKDIR /app

# Métier (source unique) + service. Copié depuis la racine du dépôt :
#   docker build -f apps/regtimer/Dockerfile .
COPY packages/content/reg_timer.py /app/packages/content/reg_timer.py
COPY apps/regtimer/server.py /app/apps/regtimer/server.py

ENV REGTIMER_HOST=0.0.0.0 REGTIMER_PORT=8099
EXPOSE 8099
USER regtimer

# -I : isolation d'imports (ignore PYTHONPATH et le cwd), défense en profondeur.
ENTRYPOINT ["python3", "-I", "/app/apps/regtimer/server.py"]
