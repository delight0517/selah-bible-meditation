import importlib.util
from pathlib import Path

root=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('temporal_learning',root/'temporal-learning.py')
module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
labels=[{'at':1000,'action':'next'},{'at':2000,'action':'scrollUp'}]
baseline=[{'at':1000,'action':'scrollDown'}]
candidate=[{'at':1000,'action':'next'},{'at':2000,'action':'scrollUp'}]
result=module.behavior_comparison(labels,baseline,candidate,[0,1])
assert result['baselineScore']['tp']==0 and result['candidateScore']['tp']==2
rows={row['action']:row for row in result['behaviors']}
assert rows['next']['baseline']['hitRate']==0 and rows['next']['candidate']['hitRate']==1
assert rows['next']['deltaPoints']==100
assert rows['scrollDown']['baseline']['falsePositives']==1 and rows['scrollDown']['candidate'] is None
missing=module.behavior_comparison(labels,[],candidate,[0,1],baseline_available=False)
assert not missing['baselineAvailable'] and missing['baselineScore'] is None
assert all('deltaPoints' not in row for row in missing['behaviors'])
print('PASS: same-heldout per-action comparison, direction errors, false positives, and missing baseline are explicit')
