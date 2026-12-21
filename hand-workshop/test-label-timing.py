import importlib.util
from pathlib import Path

root=Path(__file__).resolve().parent
s=importlib.util.spec_from_file_location('tl',root/'temporal-learning.py');tl=importlib.util.module_from_spec(s);s.loader.exec_module(tl)
timing=tl.label_motion_timing([{'at':1000,'action':'next'},{'at':1300,'action':'scrollUp'},{'at':2000,'action':'zoomIn'}],[500,600,1900])
assert timing['byFamily']['other']['count']==2 and timing['byFamily']['other']['medianMs']==600
assert timing['byFamily']['zoom']['medianMs']==100 and timing['byAction']['next']['medianMs']==500
print('PASS: action-family lag summary and peak-before-label medians')
