from corpus.challenges.problems import CATALOGUE
from corpus.learning import reasoning as rz


def test_every_problem_has_a_concept():
    missing = [s.id for s in CATALOGUE if not rz.concept_of(s.pattern)]
    assert not missing, missing


def test_concepts_well_formed():
    for cid, c in rz.CONCEPTS.items():
        assert c["area"] in rz.AREAS and c["skill"] in rz.SKILLS, cid
        assert len(c["derive"]) >= 3, cid
        for q in [c["frame"], c["choose"], *c["quiz"]]:
            assert 0 <= q["answer"] < len(q["options"]) and len(set(q["options"])) == len(q["options"]), cid
        assert len(c["quiz"]) >= 3, cid


def test_shuffle_moves_answers_and_check_grades():
    firsts = 0
    for cid in rz.CONCEPTS:
        pub = rz.public(cid)
        right = [i for i in range(len(pub["choose"]["options"])) if rz.check(cid, "choose", i)["correct"]]
        assert len(right) == 1
        firsts += right[0] == 0
        assert pub["choose"]["options"][right[0]] == rz.CONCEPTS[cid]["choose"]["options"][0]
    assert firsts < len(rz.CONCEPTS)  # not always the first option


def test_quiz_is_thematic_and_gradeable():
    qs = rz.quiz("hedge", seed=3)
    assert len(qs) == 4
    for q in qs:
        k = q["id"].split(":")[0]
        assert rz.CONCEPTS[k]["area"] == "rates"
        assert sum(rz.check("hedge", q["id"], i)["correct"] for i in range(len(q["options"]))) == 1
    assert "why" in rz.check("hedge", "frame", 9) and not rz.check("hedge", "frame", 9)["correct"]


def test_quiz_reveals_answer_but_frame_does_not():
    q = rz.check("hedge", "hedge:0", 99)
    assert not q["correct"] and isinstance(q["answer"], int) and q["why"]
    assert "answer" not in rz.check("hedge", "frame", 99)


def test_every_career_has_a_watch_playbook():
    from corpus.careers import watch
    from corpus.careers.catalog import BY_ID
    for cid in BY_ID:
        pb = watch.PLAYBOOK.get(cid, [])
        assert len(pb) >= 3, cid
        for w in pb:
            assert w["calendar"]["url"].startswith("https://") and w["digest"] and w["tags"]


def test_every_formula_with_tex_has_symbol_notes():
    from corpus.challenges.tex import TEX, WHERE
    assert set(TEX) <= set(WHERE), sorted(set(TEX) - set(WHERE))


def test_every_theory_formula_has_symbol_notes():
    from corpus.careers.objectives import THEORY
    names = {f["name"] for v in THEORY.values() for f in v["formulas"]}
    assert {"Spot from par (bootstrap)", "Forward rate"} <= names
    for v in THEORY.values():
        for f in v["formulas"]:
            assert f["where"], f["name"]


def test_watch_tags_match_word_starts_and_rank_by_relevance():
    from corpus.careers import watch
    hs = [{"title": "Ken Fisher's firm grows a Treasury ETF"}, {"title": "Weak 10-year auction tails as bid-to-cover falls"}, {"title": "Fedex earnings"}]
    out = watch.tag(hs, "rates-trader")
    assert out[0]["title"].startswith("Weak 10-year auction") and out[0]["watch"][0] == 2
    assert not next(h for h in out if h["title"].startswith("Ken"))["watch"]
    assert not next(h for h in out if h["title"] == "Fedex earnings")["watch"]  # 'fed' must not match 'fedex'
    assert watch._hit("inventor", "crude inventories fell") and watch._hit("rate cut", "two rate cuts")
