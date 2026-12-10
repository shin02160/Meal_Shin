"""Exercise the real Cherri compiler in fresh processes, never execute shortcuts."""
from pathlib import Path
import json
import plistlib
import re
import subprocess
import sys
import tempfile

compiler = Path(sys.argv[1]).resolve()
root = Path(__file__).resolve().parents[1]
source = (root / 'docs/shortcuts/meal-sleep-v11.cherri').read_text(encoding='utf-8')
names = re.findall(r"action\s+'[^']+'\s+(\w+)\(", source)
assert names == [], 'The iPhone replacement must not register any custom action'
assert not re.search(r'\bhealth(Start|End|Stage|Samples)\s*\(', source)

results = []
with tempfile.TemporaryDirectory(prefix='meal-cherri-check-') as directory:
    folder = Path(directory)
    path = folder / 'sleep.cherri'

    def compile_text(text):
        path.write_text(text, encoding='utf-8', newline='\n')
        run = subprocess.run([str(compiler), str(path), '--skip-sign', '--no-ansi'],
                             cwd=folder, capture_output=True, text=True,
                             encoding='utf-8', errors='replace')
        output = run.stdout + run.stderr
        # Cherri can report a parsing error while returning exit code zero.
        return run.returncode == 0 and 'Error:' not in output and 'panic:' not in output, output

    for attempt in range(3):
        success, output = compile_text(source)
        assert success, output
        artifact = folder / 'Meal Note Sleep V1.1 Dry Run_unsigned.shortcut'
        subprocess.run([sys.executable, str(root / 'scripts/finalize-sleep-shortcut.py'), str(artifact)], check=True, capture_output=True)
        shortcut = plistlib.loads(artifact.read_bytes())
        actions = shortcut['WFWorkflowActions']
        assert not any(a['WFWorkflowActionIdentifier'] == 'is.workflow.actions.ask' for a in actions)
        comparisons = [a['WFWorkflowActionParameters'] for a in actions if a['WFWorkflowActionIdentifier'] == 'is.workflow.actions.conditional' and a['WFWorkflowActionParameters'].get('WFControlFlowMode') == 0 and a['WFWorkflowActionParameters'].get('WFCondition') in (0,1,2,3)]
        assert len(comparisons) == 4
        assert all('WFNumberValue' in p and 'WFDate' not in p for p in comparisons)
        questions = shortcut.get('WFWorkflowImportQuestions', [])
        assert len(questions) == 1
        question = questions[0]
        assert question['DefaultValue'] == '' and question['ParameterKey'] == 'WFTextActionText'
        target = actions[question['ActionIndex']]
        assert target['WFWorkflowActionIdentifier'] == 'is.workflow.actions.gettext'
        assert target['WFWorkflowActionParameters']['WFTextActionText'] == ''
        assert '@zone = "Asia/Seoul"' in source
        requests = [a for a in actions if a['WFWorkflowActionIdentifier'] == 'is.workflow.actions.downloadurl']
        assert len(requests) == 1
        request = requests[0]['WFWorkflowActionParameters']
        assert request['WFURL'].endswith('/api/sleep/apple-health/sync?dryRun=true')
        assert request['WFHTTPMethod'] == 'POST'
        headers = request['WFHTTPHeaders']
        assert 'token' in repr(headers) and 'Bearer' in repr(headers)
        details = [a for a in actions if a['WFWorkflowActionIdentifier'] == 'is.workflow.actions.properties.health.quantity']
        assert {a['WFWorkflowActionParameters']['WFContentItemPropertyName'] for a in details} == {'Start Date', 'End Date', 'Value'}
        assert sum(a['WFWorkflowActionIdentifier'] == 'is.workflow.actions.filter.health.quantity' for a in actions) == 1
        assert not any(a['WFWorkflowActionIdentifier'].endswith('rawaction') for a in actions)
        assert not any('health.quantity.log' in a['WFWorkflowActionIdentifier'] for a in actions)
        results.append({'freshProcess': attempt + 1, 'compiled': True, 'dryRunOnly': True, 'nativeHealthActions': True, 'runtimeInputPrompts': 0, 'oneTimeTokenSetup': True})

    legacy = "\naction 'properties.health.quantity' healthStart(variable sample: 'WFInput'): date {\n    \"WFContentItemPropertyName\": \"Start Date\"\n}\n"
    success, output = compile_text(source + legacy)
    assert success, output
    results.append({'legacyHealthStartCoexistence': True})
    block = legacy
    success, output = compile_text(source + legacy + block)
    assert not success and "Duplicate declaration of action 'healthStart()'" in output, output
    results.append({'actualDuplicateDeclarationRejected': True})

print(json.dumps({'compiler': 'Cherri v2.4.0', 'customDeclarations': 0, 'postprocessingRequired': True, 'checks': results, 'deviceExecution': False, 'networkRequests': 0}, indent=2))
