# core/__init__.py
# Do not eagerly import Celery during initial bootstrap on Windows to avoid billiard/multiprocessing lock
