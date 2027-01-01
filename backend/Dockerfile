FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
WORKDIR /srv
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app app
COPY donnees donnees

RUN useradd --system --no-create-home --shell /usr/sbin/nologin api
USER api

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s \
    CMD ["python", "-c", "import urllib.request as u; u.urlopen('http://127.0.0.1:8000/sante', timeout=3)"]

# Un seul processus : la limite des essais de connexion est gardée en mémoire.
CMD ["sh", "-c", "python -m app.amorce && exec uvicorn app.main:app --host 0.0.0.0 --port 8000"]
