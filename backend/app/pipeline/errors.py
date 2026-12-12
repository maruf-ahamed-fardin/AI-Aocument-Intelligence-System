import re

_PATH = re.compile(r"""['"]?(?:[A-Za-z]:)?[\\/][^'"\n]*[\\/][^'"\n]*['"]?""")


def safe_reason(exc: BaseException) -> str:
    """Library error text without file-system paths (they would leak server details to API users)."""
    return _PATH.sub("<file>", str(exc)).strip() or exc.__class__.__name__


class PipelineError(Exception):
    """A document problem that retrying will not fix (bad file, unsupported content)."""


class UnsupportedFileError(PipelineError):
    pass


class CorruptedFileError(PipelineError):
    pass


class TransientError(Exception):
    """A temporary failure (LLM rate limit, network) that is worth retrying."""


class QuotaExceededError(Exception):
    """The LLM provider's quota is used up for a long period (e.g. a daily limit).
    Not retried automatically; the document fails with a clear message and can be reprocessed later."""
