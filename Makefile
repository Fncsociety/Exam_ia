superuser:
	docker compose exec backend python manage.py createsuperuser

migrate:
	docker compose exec backend python manage.py makemigrations
	docker compose exec backend python manage.py migrate

test:
	docker compose exec backend pytest
