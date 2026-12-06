FROM python:3.12-slim

WORKDIR /app

COPY backend/requirements.txt .

RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Conserver une copie des images initiales hors du Persistent Disk
RUN mkdir -p /app/seed_uploads && \
    cp -a /app/backend/static/uploads/. /app/seed_uploads/

WORKDIR /app/backend

EXPOSE 8080

# UPLOAD_FOLDER peut pointer vers un disque persistant (ex. Render Disk : /var/data/uploads).
# Sans variable, le défaut reste /app/backend/static/uploads.
CMD ["sh", "-c", "UPLOAD_DIR=${UPLOAD_FOLDER:-/app/backend/static/uploads}; mkdir -p \"$UPLOAD_DIR\"; cp -an /app/seed_uploads/. \"$UPLOAD_DIR\"/ 2>/dev/null || true; gunicorn --bind 0.0.0.0:${PORT:-8080} app:app"]