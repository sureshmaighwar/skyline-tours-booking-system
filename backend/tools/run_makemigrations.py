"""Run makemigrations from backend dir: python tools/run_makemigrations.py"""
import os
import sys

if __name__ == "__main__":
    backend = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    sys.path.insert(0, backend)
    os.chdir(backend)
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
    import django

    django.setup()
    from django.core.management import call_command

    call_command("makemigrations", interactive=False)
