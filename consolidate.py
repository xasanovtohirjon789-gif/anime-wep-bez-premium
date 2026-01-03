import os
import shutil
from pathlib import Path

base_dir = Path(r'c:\Users\Lenovo\Desktop\anime wep')
os.chdir(base_dir)

root_dir = base_dir / 'root'
root_dir.mkdir(exist_ok=True)

extensions = ['*.html', '*.json', '*.yml', '*.md']
patterns = [base_dir.glob(ext) for ext in extensions]

count = 0
for pattern in patterns:
    for file in pattern:
        if file.is_file():
            shutil.move(str(file), str(root_dir / file.name))
            count += 1

for file in base_dir.glob('.env*'):
    if file.is_file():
        shutil.move(str(file), str(root_dir / file.name))
        count += 1

print(f'Moved {count} files to root folder')

files = sorted([f.name for f in root_dir.iterdir() if f.is_file()])
for f in files:
    print(f'  {f}')
