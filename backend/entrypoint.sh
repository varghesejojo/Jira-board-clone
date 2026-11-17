#!/usr/bin/env sh
set -e

echo "==> Waiting for PostgreSQL to become available..."
while ! nc -z ${POSTGRES_HOST:-postgres} ${POSTGRES_PORT:-5432}; do
  sleep 0.5
done
echo "==> PostgreSQL is ready!"

echo "==> Running database migrations..."
python manage.py migrate --noinput

echo "==> Collecting static assets..."
python manage.py collectstatic --noinput --clear || true

echo "==> Executing application process..."
exec "$@"
