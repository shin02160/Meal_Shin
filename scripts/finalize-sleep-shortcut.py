"""Normalize Cherri 2.4 nested filter encoding. No secrets, network or health writes.
Run after cherri docs/shortcuts/meal-sleep-v11.cherri --skip-sign.
The emitted unsigned file must be signed locally on macOS before installation.
"""
from pathlib import Path
import plistlib
import sys

path = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path(__file__).resolve().parents[1] / "docs/shortcuts/Meal Note Sleep V1.1 Dry Run_unsigned.shortcut"
shortcut = plistlib.loads(path.read_bytes())
# Cherri 2.4 loses rawAction identifiers when their output is assigned to a variable.
# Restore only the four known health reads, preserving all compiler UUID references.
for action in shortcut['WFWorkflowActions']:
    if action['WFWorkflowActionIdentifier'] != 'is.workflow.actions.rawaction':
        continue
    params = action['WFWorkflowActionParameters']
    if 'WFContentItemFilter' in params:
        action['WFWorkflowActionIdentifier'] = 'is.workflow.actions.filter.health.quantity'
    elif params.get('WFContentItemPropertyName') in ('Start Date', 'End Date', 'Value'):
        action['WFWorkflowActionIdentifier'] = 'is.workflow.actions.properties.health.quantity'
    else:
        raise ValueError('Unexpected rawAction: refuse to guess its native identifier')
filters = [a for a in shortcut["WFWorkflowActions"] if a["WFWorkflowActionIdentifier"] == "is.workflow.actions.filter.health.quantity"]
assert len(filters) == 1
filters[0]["WFWorkflowActionParameters"]["WFContentItemFilter"] = {
    "WFSerializationType": "WFContentPredicateTableTemplate",
    "Value": {
        "WFActionParameterFilterPrefix": 1,
        "WFContentPredicateBoundedDate": False,
        "WFActionParameterFilterTemplates": [
            {"Property": "Type", "Operator": 4, "Bounded": True, "Removable": False,
             "Values": {"Enumeration": {"Value": "Sleep", "WFSerializationType": "WFStringSubstitutableState"}}},
            {"Property": "Start Date", "Operator": 2, "Removable": True,
             "Values": {"Date": {"WFSerializationType": "WFTextTokenAttachment", "Value": {"Type": "Variable", "VariableName": "from"}}}},
        ],
    },
}
assert not any(a["WFWorkflowActionIdentifier"].endswith("rawaction") for a in shortcut["WFWorkflowActions"])
requests = [a for a in shortcut["WFWorkflowActions"] if a["WFWorkflowActionIdentifier"] == "is.workflow.actions.downloadurl"]
assert len(requests) == 1
assert requests[0]["WFWorkflowActionParameters"]["WFURL"].endswith("/api/sleep/apple-health/sync?dryRun=true")
path.write_bytes(plistlib.dumps(shortcut, sort_keys=False))
print("Cherri native filter finalized; dry-run-only POST, no embedded token; unsigned artifact.")
