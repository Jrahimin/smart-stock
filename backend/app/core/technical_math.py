"""Pure price-series calculations shared by domestic and international markets."""

from app.core.constants.trading_constants import DEFAULT_RSI_PERIOD


def average(values: list[float]) -> float | None:
    if not values:
        return None
    return sum(values) / len(values)


def calculate_sma(values: list[float], period: int) -> float | None:
    if len(values) < period:
        return None
    return average(values[-period:])


def calculate_rsi(values: list[float], period: int = DEFAULT_RSI_PERIOD) -> float | None:
    """Wilder-smoothed RSI.

    Returns 50.0 (neutral) for a perfectly flat series so dormant / floor-price
    names are not misread as maximally overbought.
    """
    if len(values) <= period:
        return None
    changes = [values[index + 1] - values[index] for index in range(len(values) - 1)]
    gains = [max(change, 0.0) for change in changes]
    losses = [abs(min(change, 0.0)) for change in changes]

    avg_gain = sum(gains[:period]) / period
    avg_loss = sum(losses[:period]) / period
    for index in range(period, len(changes)):
        avg_gain = (avg_gain * (period - 1) + gains[index]) / period
        avg_loss = (avg_loss * (period - 1) + losses[index]) / period

    if avg_gain == 0 and avg_loss == 0:
        return 50.0
    if avg_loss == 0:
        return 100.0
    relative_strength = avg_gain / avg_loss
    return 100 - 100 / (1 + relative_strength)
