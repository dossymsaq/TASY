import sys
base_html = open('b.html').read()
base_js = open('common.js').read()
T = {
 'blue': {
   '--bg:#0C1512': '--bg:#0A1A3A', '--card:#13201B': '--card:#10264F', '--ink:#F1F6F2': '--ink:#F4F7FF', '--txt:#CBD7D1': '--txt:#C9D4EC',
   '--mut:#7F918A': '--mut:#8796B8', '--line:#24352F': '--line:#1E3666', '--lime:#C8F031': '--lime:#FFD21F',
   '#15231D': '#0F2550', '#2E463D': '#1E3A6E', '#223A31': '#1A3466', '#41604F': '#3A5488', '#18261F': '#0D2148',
   'rgba(12,21,18,': 'rgba(10,26,58,', 'rgba(200,240,49,': 'rgba(255,210,31,', 'rgba(19,32,27,': 'rgba(16,38,79,',
   '#C8F031': '#FFD21F', '#0C1512': '#0A1A3A'},
 'warm': {
   '--bg:#0C1512': '--bg:#F4EEE3', '--card:#13201B': '--card:#FFFFFF', '--ink:#F1F6F2': '--ink:#1E2A22', '--txt:#CBD7D1': '--txt:#3E4A42',
   '--mut:#7F918A': '--mut:#7A7466', '--line:#24352F': '--line:#E0D6C4', '--lime:#C8F031': '--lime:#E8641B', '--red:#FF5A47': '--red:#C0392B',
   '#15231D': '#E9DFCC', '#2E463D': '#CDBFA6', '#223A31': '#D3C3A6', '#41604F': '#A89A80', '#18261F': '#E4D8C2',
   'rgba(12,21,18,': 'rgba(244,238,227,', 'rgba(200,240,49,': 'rgba(232,100,27,', 'rgba(19,32,27,': 'rgba(255,255,255,',
   '#C8F031': '#E8641B', '#0C1512': '#F4EEE3'},
}
for name, rep in T.items():
    h, j = base_html, base_js
    for a, b in rep.items():
        h = h.replace(a, b); j = j.replace(a, b)
    if name == 'warm':
        # on the orange creative keep text dark for contrast
        h = h.replace('.C { background: var(--lime); color: var(--bg); }', '.C { background: var(--lime); color: #1E2A22; }')
        h = h.replace('.C .brand { color: var(--bg); }', '.C .brand { color: #1E2A22; }')
        h = h.replace('.C .cta { background: var(--bg); color: var(--lime);', '.C .cta { background: #1E2A22; color: #fff;')
        h = h.replace('.C .stamp { position: absolute; border: 6px solid var(--bg);', '.C .stamp { position: absolute; border: 6px solid #1E2A22;')
        h = h.replace('.C .card { position: absolute; background: var(--bg); color: var(--ink);', '.C .card { position: absolute; background: #1E2A22; color: #fff;')
        h = h.replace('.C .card .t { font-weight: 800; letter-spacing: .16em; color: var(--lime);', '.C .card .t { font-weight: 800; letter-spacing: .16em; color: #FFB27A;')
        h = h.replace('style="background:var(--bg);color:var(--lime);padding:0 10px;border-radius:8px"', 'style="background:#1E2A22;color:#fff;padding:0 10px;border-radius:8px"')
        h = h.replace('.cta { position: absolute; display: flex; align-items: center; justify-content: center; gap: 18px; background: var(--lime); color: var(--bg);', '.cta { position: absolute; display: flex; align-items: center; justify-content: center; gap: 18px; background: var(--lime); color: #fff;')
        h = h.replace('.ben i { flex: none; border-radius: 12px; background: var(--lime); color: var(--bg);', '.ben i { flex: none; border-radius: 12px; background: var(--lime); color: #fff;')
        h = h.replace('.steps b { flex: none; color: var(--bg);', '.steps b { flex: none; color: #fff;')
        h = h.replace('.tag { position: absolute; background: var(--lime); color: var(--bg);', '.tag { position: absolute; background: var(--lime); color: #fff;')
        h = h.replace('.badge { position: absolute; border-radius: 50%; background: var(--lime); color: var(--bg);', '.badge { position: absolute; border-radius: 50%; background: var(--lime); color: #fff;')
        h = h.replace('.C .grid { background-image: linear-gradient(rgba(244,238,227,.07)', '.C .grid { background-image: linear-gradient(rgba(30,42,34,.08)').replace('linear-gradient(90deg, rgba(244,238,227,.07)', 'linear-gradient(90deg, rgba(30,42,34,.08)')
        h = h.replace("p.poly.setAttribute('stroke', 'rgba(244,238,227,.25)')", "p.poly.setAttribute('stroke', 'rgba(30,42,34,.25)')")
        h = h.replace('background:var(--lime);padding:6px 12px;border-radius:8px">Автор', 'background:var(--lime);color:#1E2A22;padding:6px 12px;border-radius:8px">Автор')
        h = h.replace('</style>', '.C .card .ben div { color: #fff; } .ben i[style*="background:#fff"] { color: #1E2A22 !important; }</style>', 1)
    h = h.replace('<script src="common.js">', f'<script src="common-{name}.js">')
    open(f'b-{name}.html', 'w').write(h); open(f'common-{name}.js', 'w').write(j)
    print(name)
