import json, sys, pathlib
R = pathlib.Path(__file__).parent
head = (R / "head.inc").read_text()
end = None
for name in sys.argv[1:]:
    src = (R / f"{name}.src.html").read_text()
    cues = (R / f"{name}_cues.json").read_text()
    out = src.replace("<!--HEAD-->", head).replace("/*CUES*/", cues)
    # END_HTML comes from common.js; inject at load time
    out = out.replace("<!--END-->", '<div id="endslot"></div><script>document.getElementById("endslot").outerHTML = END_HTML;</script>')
    (R / f"{name}.html").write_text(out)
    print("wrote", name)
