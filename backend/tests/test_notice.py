from app.services.notice import clean_notice


def test_removes_back_to_back_repeat_ignoring_case():
    raw = "Go to www.getyouhome.gov for more information Go to www.GetYouHome.gov for more information."
    assert clean_notice(raw) == "Go to www.getyouhome.gov for more information."


def test_keeps_text_without_repeats():
    raw = "Lane 3 closed for construction until 6 PM. Expect delays."
    assert clean_notice(raw) == raw


def test_short_repeats_are_left_alone():
    assert clean_notice("very very busy today") == "very very busy today"


def test_empty_is_none():
    assert clean_notice("") is None
    assert clean_notice(None) is None
