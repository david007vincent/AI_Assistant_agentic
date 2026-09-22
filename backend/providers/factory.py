from providers.anthropic import AnthropicProvider
from providers.anthropic_subscription import AnthropicSubscriptionProvider
from providers.openai import OpenAIProvider

_provider_instances: dict[str, object] = {}
_subscription_provider: AnthropicSubscriptionProvider | None = None


def get_provider(provider: str, api_key: str):
    global _subscription_provider
    if provider == "anthropic_subscription":
        if _subscription_provider is None:
            _subscription_provider = AnthropicSubscriptionProvider()
        return _subscription_provider

    key = f"{provider}:{api_key}"
    if key not in _provider_instances:
        if provider == "anthropic":
            _provider_instances[key] = AnthropicProvider(api_key)
        elif provider == "openai":
            _provider_instances[key] = OpenAIProvider(api_key)
        else:
            raise ValueError(f"Provider inconnu: {provider}")
    return _provider_instances[key]
