"""Build the Read Check wrapper without changing the confirmed native Health filter.

Cherri 2.3 serializes nested rawAction dictionaries as dictionary-editor fields
and labels assigned raw actions as rawaction. Restore the literal native
parameters from this source only, preserving compiler-generated UUID wiring.
This never runs a shortcut, sends health data, signs, or reads credentials.
"""
from pathlib import Path
import argparse
import json
import plistlib
import subprocess
import tempfile

HEALTH = "is.workflow.actions.filter.health.quantity"
HELPER = "Meal Note Sleep Auto Sync"
NAME = "Meal Note Sleep Read Check_unsigned.shortcut"


def require(condition, message):
    if not condition:
        raise ValueError(message)


def build(compiler, source, output):
    text = source.read_text(encoding="utf-8")
    marker = f'rawAction("{HEALTH}", '
    require(text.count(marker) == 1, "Expected one literal native Health query")
    params, _ = json.JSONDecoder().raw_decode(text.split(marker, 1)[1])
    templates = params["WFContentItemFilter"]["Value"]["WFActionParameterFilterTemplates"]
    require(len(templates) == 2, "Unexpected query predicates")
    require(templates[0]["Property"] == "Type" and templates[0]["Operator"] == 4
            and templates[0]["Values"]["Enumeration"]["Value"] == "Sleep", "Expected Sleep type")
    require(templates[1]["Property"] == "Start Date" and templates[1]["Operator"] == 1001
            and templates[1]["Values"] == {"Number": "2", "Unit": 16}, "Expected native last-2-days predicate")
    require(params["WFContentItemSortProperty"] == "Start Date"
            and params["WFContentItemSortOrder"] == "Latest First"
            and params["WFContentItemLimitEnabled"] is False, "Unexpected sort or limit")
    with tempfile.TemporaryDirectory(prefix="meal-read-check-") as temporary:
        work = Path(temporary)
        staged = work / source.name
        staged.write_text(text, encoding="utf-8", newline="\n")
        run = subprocess.run([str(compiler), str(staged), "--skip-sign", "--no-ansi"],
                             cwd=work, capture_output=True, text=True, encoding="utf-8", errors="replace")
        log = run.stdout + run.stderr
        require(run.returncode == 0 and "Error:" not in log and "panic:" not in log,
                "Cherri compilation failed; no artifact published")
        workflow = plistlib.loads((work / NAME).read_bytes())
    actions = workflow["WFWorkflowActions"]
    require(len(actions) == 3, "Expected query, samples variable, helper call only")
    query, variable, call = actions
    require(query["WFWorkflowActionIdentifier"] in (HEALTH, "is.workflow.actions.rawaction"),
            "Unexpected query action")
    query["WFWorkflowActionIdentifier"] = HEALTH
    native = query["WFWorkflowActionParameters"]
    require("UUID" in native, "Query UUID missing")
    native.update(params)
    require(variable["WFWorkflowActionIdentifier"] == "is.workflow.actions.setvariable", "Variable missing")
    v = variable["WFWorkflowActionParameters"]
    require(v["WFVariableName"] == "samples", "Expected samples variable")
    require(v["WFInput"]["Value"]["OutputUUID"] == native["UUID"], "Disconnected Health output")
    require(call["WFWorkflowActionIdentifier"] == "is.workflow.actions.runworkflow", "Helper call missing")
    c = call["WFWorkflowActionParameters"]
    require(c["WFWorkflowName"] == HELPER, "Unexpected helper")
    require(c["WFInput"]["Value"] == {"Type": "Variable", "VariableName": "samples"}, "Disconnected helper input")
    require(not workflow.get("WFWorkflowImportQuestions"), "Read Check must not contain credentials")
    output.parent.mkdir(parents=True, exist_ok=True)
    encoded = plistlib.dumps(workflow, sort_keys=False)
    require(plistlib.loads(encoded) == workflow, "Artifact failed serialization round trip")
    output.write_bytes(encoded)
    return {"compiled": True, "nativeFilterPreserved": True, "helperInput": "samples",
            "actions": 3, "signed": False, "deviceExecuted": False, "networkRequests": 0}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("compiler", type=Path)
    parser.add_argument("--source", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    print(json.dumps(build(args.compiler.resolve(), args.source.resolve(), args.output.resolve()), indent=2))
