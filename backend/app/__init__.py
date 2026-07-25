"""Node Hub backend application."""

from importlib.metadata import PackageNotFoundError
from importlib.metadata import version as package_version

try:
    __version__ = package_version("node-hub-backend")
except PackageNotFoundError:
    __version__ = "0.0.0"

__all__ = ["__version__"]
