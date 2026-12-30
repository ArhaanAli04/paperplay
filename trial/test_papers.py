import pymupdf

from papers import text_of


def test_text_from_a_pdf() -> None:
    with pymupdf.open() as pdf:  # type: ignore[no-untyped-call]
        pdf.new_page().insert_text((72, 72), "A made-up paper about flocks.")
        content = pdf.tobytes()
    assert text_of(content) == "A made-up paper about flocks."


def test_text_from_a_web_page_leaves_out_what_nobody_sees() -> None:
    page = b"<html><style>p {}</style><h1>Flocks</h1><p>Three   rules.</p><script>steal()</script></html>"
    assert text_of(page) == "Flocks\nThree rules."
