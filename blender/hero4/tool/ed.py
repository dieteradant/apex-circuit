"""ed.py: exact text replacements that fail loudly"""
def ed(path, *pairs):
    s = open(path).read()
    for a, b in pairs:
        n = s.count(a)
        if n != 1: raise SystemExit(f'{path}: found {n} times: {a[:90]}')
        s = s.replace(a, b)
    open(path, 'w').write(s)
