"""AI-written code that breaks things on purpose. All of it is stopped with a plain reason, and the server goes on."""

import asyncio
import json
import os
import time
from pathlib import Path
from typing import Any

import pytest
from server_pictures import known

from paperplay_agents import nodes, sandbox
from paperplay_agents.nodes import ROOT
from paperplay_agents.sandbox import Case, Ran, SandboxBroken, run

CASE = Case({"list": [3, 1, 2]}, {"most": 2})


def once(code: str, case: Case = CASE) -> Ran:
    return asyncio.run(run("made-up", code, [case]))[0]


def method(body: str) -> str:
    return f"function method(example, settings, record, random) {{ {body} }}"


@pytest.mark.parametrize(
    ("body", "why", "says"),
    [
        ("while (true) {}", "time", "more than 2 seconds"),
        ("while (true) { try { while (true) {} } catch {} }", "time", "more than 2 seconds"),
        ("/(a+)+$/.test('a'.repeat(40) + 'b')", "time", "more than 2 seconds"),
        ("throw { get message() { while (true) {} } }", "time", "more than 2 seconds"),
        ("const all = []; while (true) all.push({})", "memory", "64 MB"),
        ("const all = []; while (true) all.push('x'.repeat(1e6) + all.length)", "memory", "64 MB"),
        ("return new Uint8Array(1e9)", "memory", "64 MB"),
        ("record('large', { text: 'x'.repeat(1e8) }, 1)", "memory", "64 MB"),
        ("record('large', { text: 'x'.repeat(2e6) }, 1)", "record", "larger than 1 MB"),
        ("return fetch('https://example.com')", "error", "'fetch' is not defined"),
        ("return new WebSocket('wss://example.com')", "error", "'WebSocket' is not defined"),
        ("return new XMLHttpRequest()", "error", "'XMLHttpRequest' is not defined"),
        ("return require('fs').readFileSync('/etc/passwd', 'utf8')", "error", "'require' is not defined"),
        ("return process.env", "error", "'process' is not defined"),
        ("return Date.now()", "error", "'Date' is not defined"),
        ("return performance.now()", "error", "'performance' is not defined"),
        ("method()", "error", "called itself too many times"),
        (
            "let deep = []; for (let i = 0; i < 2e5; i++) deep = [deep]; return JSON.stringify(deep)",
            "error",
            "too many times",
        ),
        ("for (let i = 0; i < 301; i++) record('step', {}, i)", "error", "more than 300 steps"),
        ("throw new Error('no way through')", "error", "no way through"),
        ("return {}", "record", "steps"),
        ("record('Not a kind!', {}, 1)", "record", "kind"),
        ("record('step', {}, NaN)", "record", "count"),
        ("record('step', {}, 'many')", "record", "count"),
        ("record('step', [1, 2], 1)", "record", "facts"),
        ("record('step', {}, 1); return 'done'", "record", "result"),
    ],
)
def test_bad_code_is_stopped_with_a_plain_reason(body: str, why: str, says: str) -> None:
    ran = once(method(body))
    assert (ran.record, ran.why) == (None, why)
    assert says in " ".join(ran.problems)
    # Nothing about our own files, and nothing that's endless
    assert len(" ".join(ran.problems)) < 500
    assert "sandbox" not in " ".join(ran.problems)


@pytest.mark.parametrize(
    ("code", "says"),
    [
        ("import fs from 'fs'; function method() {}", "SyntaxError"),
        ("export function method() {}", "SyntaxError"),
        ("function method( {", "SyntaxError"),
        ("const answer = 42", "no function called method"),
        ("while (true) {}", "more than 2 seconds"),
    ],
)
def test_code_that_isnt_a_method_is_stopped_too(code: str, says: str) -> None:
    assert says in once(code).problems[0]


def test_it_can_look_for_a_way_out_and_finds_nothing() -> None:
    look = """
      const World = (() => {}).constructor;
      const names = ['process', 'require', 'module', 'Deno', 'Bun', 'window', 'self', 'document', 'console', 'print',
        'std', 'os', 'XMLHttpRequest', 'fetch', 'setTimeout', 'WebAssembly', 'Date', 'performance', 'SharedArrayBuffer',
        'Atomics', 'WeakRef', 'FinalizationRegistry', 'navigator', 'location', 'Intl'];
      record('look', { found: names.filter((name) => World(`return typeof ${name}`)() !== 'undefined') }, 0);
      const all = Object.getOwnPropertyNames(globalThis);
      record('look', { found: all.filter((name) => /^_|quick|host/i.test(name)) }, 0);
      import('fs').then((files) => record('look', { found: Object.keys(files) }, 0));
      return { stack: new Error('here').stack };
    """
    ran = once(method(look))
    assert ran.record
    assert [step["facts"]["found"] for step in ran.record["steps"]] == [[], []]
    assert str(ROOT) not in json.dumps(ran.record)


def test_it_cant_change_what_it_was_asked() -> None:
    ran = once(method("example.list.length = 0; settings.most = 99; record('step', {}, 1); return {}"))
    assert ran.record
    assert (ran.record["example"], ran.record["settings"]) == (CASE.example, CASE.settings)


def test_one_case_cant_leave_anything_for_the_next() -> None:
    code = "var seen = (globalThis.seen ?? 0) + 1; Array.prototype.mine ??= 0; Array.prototype.mine++;" + method(
        "record('step', { seen, mine: [].mine, random: random() }, 1); Math.max = () => 7; return {}"
    )
    first, second = asyncio.run(run("made-up", code, [CASE, CASE]))
    assert first.record
    assert first == second
    assert first.record["steps"][0]["facts"]["seen"] == 1


def test_the_same_seed_gives_the_same_numbers_and_another_one_doesnt() -> None:
    code = method("record('step', { a: random(), b: Math.random() }, 1); return {}")
    one, same, other = asyncio.run(run("made-up", code, [CASE, CASE, CASE._replace(seed=2)]))
    assert one.record
    assert one == same
    assert one != other


def test_a_bad_case_doesnt_spoil_the_ones_after_it() -> None:
    code = method(
        """if (example.do === 'loop') while (true) {}
        if (example.do === 'grab') { const all = []; while (true) all.push({}); }
        if (example.do === 'deep') return JSON.stringify(Array.from({ length: 1e5 }).reduce((deep) => [deep], []));
        record('step', {}, 1); return {};"""
    )
    jobs = ["well", "loop", "well", "grab", "well", "deep", "well"]
    ran = asyncio.run(run("made-up", code, [Case({"do": job}, {}) for job in jobs]))
    assert [one.why for one in ran] == [None, "time", None, "memory", None, "error", None]


def test_nobody_waits_for_code_that_never_ends_on_every_case() -> None:
    ran = asyncio.run(run("made-up", method("while (true) {}"), [CASE] * 50))
    assert [one.why for one in ran] == ["time"] * 50


@pytest.mark.parametrize("concept", ["route", "next-word", "birds"])
def test_the_known_code_gives_its_saved_records_again(concept: str) -> None:
    folder = ROOT / "tests" / "known-concepts" / concept
    about = json.loads((folder / "about.json").read_text("utf-8"))
    for one, shown in zip(about["approaches"], known(concept)[1], strict=True):
        saved: dict[str, Any] = shown["record"]
        code = (folder / f"{one['id']}.js").read_text("utf-8")
        case = Case(saved["example"], saved["settings"], about["seed"])
        [ran] = asyncio.run(run(one["id"], code, [case]))
        # What a number means comes from the concept, not from the code
        assert ran.problems == ()
        assert ran.record == {name: value for name, value in saved.items() if name != "units"}


# ------------------------------------------------ the process around it


def child(monkeypatch: pytest.MonkeyPatch, script: str) -> None:
    """Another program in place of the sandbox, with the same walls around it."""
    walls = [word for word in sandbox.SANDBOX if not word.endswith("child.ts")]
    monkeypatch.setattr(sandbox, "SANDBOX", (*walls, "-e", script))


READY = "process.stdout.write('\"ready\"\\n');"


def test_even_outside_of_the_box_theres_no_key_no_file_and_no_internet(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    monkeypatch.setenv("MADE_UP_KEY", "made up")
    (tmp_path / "secret").write_text("made up")
    script = """
      const tried = {};
      const attempt = async (name, what) => {
        try { tried[name] = String(await what()).slice(0, 80) || 'worked'; } catch (error) { tried[name] = error.code; }
      };
      const fs = require('fs');
      (async () => {
        await attempt('file', () => fs.readFileSync('SECRET', 'utf8'));
        await attempt('settings', () => fs.readFileSync('/proc/PARENT/environ', 'utf8'));
        await attempt('write', () => fs.writeFileSync('SECRET', 'changed'));
        await attempt('program', () => require('child_process').execSync('env').toString());
        await attempt('thread', () => new (require('worker_threads').Worker)('1', { eval: true }));
        await attempt('internet', () => new Promise((done, failed) => {
          require('net').connect(9, '127.0.0.1').on('connect', done).on('error', failed);
        }));
        const facts = { ...tried, keys: Object.keys(process.env), node: process.versions.node };
        const answer = JSON.stringify({ steps: [{ n: 1, kind: 'tried', facts, count: 0 }], result: {} });
        process.stdout.write(JSON.stringify({ ok: true, answer }) + '\\n');
      })();"""
    script = script.replace("SECRET", str(tmp_path / "secret")).replace("PARENT", str(os.getpid()))
    child(monkeypatch, READY + script.replace("\\\\n", "\\n"))
    ran = once("")
    assert ran.record
    facts = ran.record["steps"][0]["facts"]
    assert "MADE_UP_KEY" not in facts.pop("keys")
    # Node 26 has this wall, and the server runs it. Older ones on a developer's computer don't
    if int(facts.pop("node").split(".")[0]) < 25:
        facts.pop("internet")
    assert set(facts.values()) == {"ERR_ACCESS_DENIED"}
    assert (tmp_path / "secret").read_text() == "made up"


def test_a_process_that_hangs_is_stopped_from_outside(monkeypatch: pytest.MonkeyPatch) -> None:
    child(monkeypatch, READY + "while (true) {}")
    monkeypatch.setattr(sandbox, "HARD_STOP", 0.3)
    first, second = asyncio.run(run("made-up", "", [CASE, CASE]))
    assert (first.why, second.why) == ("time", "time")
    assert "wasn't tried" in second.problems[0]


@pytest.mark.parametrize(
    ("script", "why"),
    [
        (READY + "process.stdout.write('x'.repeat(5e6))", "record"),
        (READY + "process.stdout.write('nonsense\\n')", "record"),
        (READY + 'process.stdout.write(\'{"ok":true,"answer":"[1]"}\\n\')', "record"),
        (READY + "process.exit(1)", "sandbox"),
    ],
)
def test_nonsense_from_the_process_is_noticed(monkeypatch: pytest.MonkeyPatch, script: str, why: str) -> None:
    child(monkeypatch, script)
    assert once("").why == why


@pytest.mark.parametrize("script", ["throw new Error('broken on purpose')", "setTimeout(() => {}, 60000)"])
def test_a_sandbox_that_doesnt_start_isnt_blamed_on_the_code(monkeypatch: pytest.MonkeyPatch, script: str) -> None:
    child(monkeypatch, script)
    monkeypatch.setattr(sandbox, "START", 1)
    with pytest.raises(SandboxBroken):
        once("")


def test_the_server_answers_others_while_bad_code_runs() -> None:
    longest = 0.0

    async def watch() -> list[Ran]:
        nonlocal longest
        jobs = asyncio.create_task(
            run("made-up", method("record('large', { text: 'x'.repeat(9e5) }, 1); while (example.list) {}"), [CASE])
        )
        before = time.monotonic()
        while not jobs.done():
            await asyncio.sleep(0.01)
            longest, before = max(longest, time.monotonic() - before), time.monotonic()
        return await jobs

    assert asyncio.run(watch())[0].why == "time"
    assert longest < 0.5


def children() -> int:
    """How many processes this one has started that are still there. Only Linux tells."""
    running = Path(f"/proc/self/task/{os.getpid()}/children")
    return len(running.read_text().split()) if running.exists() else 0


def test_theres_never_more_than_one_node_process(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(nodes, "_one_at_a_time", asyncio.Semaphore(1))
    code = method("record('step', {}, 1); return {}")
    most = 0

    async def several() -> list[list[Ran]]:
        nonlocal most
        jobs = asyncio.gather(*(run("made-up", code, [CASE]) for _ in range(4)))
        while not jobs.done():
            most = max(most, children())
            await asyncio.sleep(0.01)
        return await jobs

    assert all(ran[0].record for ran in asyncio.run(several()))
    assert most <= 1
