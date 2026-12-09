"""Energy forecasting (Prophet)."""
import logging
import warnings

# Prophet's own code triggers pandas deprecation warnings and logs an ERROR when the
# optional plotly package is missing (we never plot). Keep the server log clean.
warnings.filterwarnings("ignore", module=r"prophet(\.|$)")
logging.getLogger("prophet.plot").setLevel(logging.CRITICAL)
