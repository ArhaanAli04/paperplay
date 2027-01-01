"""An answer of the server that isn't what was asked for."""


class Problem(Exception):
    """With one sentence for people."""

    def __init__(self, status: int, says: str) -> None:
        super().__init__(says)
        self.status, self.says = status, says
