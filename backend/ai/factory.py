from django.conf import settings
from django.core.exceptions import ImproperlyConfigured
from .base import AIProvider
from .fake import FakeProvider
from .ollama_provider import OllamaProvider


def get_provider() -> AIProvider:
    if settings.AI_PROVIDER == "ollama":
        return OllamaProvider()
    if settings.AI_PROVIDER == "fake":
        if not settings.DEBUG:
            raise ImproperlyConfigured("Le fournisseur fake est réservé au développement et aux tests.")
        return FakeProvider()
    raise ImproperlyConfigured(
        "Fournisseur IA non pris en charge. Configurez AI_PROVIDER=ollama."
    )
