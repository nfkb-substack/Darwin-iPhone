"""Site privé : pendant une musique d'un original, le surlignement du texte reste sur la dernière phrase dite avant la musique
(et non sur la première phrase après, quand une phrase commence exactement à la coupure). Patch idempotent de site_construction/prive_lecteur.js.
Usage : python3 outils/ajouter_musique_prive.py   (depuis le dossier Darwin), puis reconstruire le site privé (build_prive.py)."""
import os, shutil, sys
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "site_construction", "prive_lecteur.js")
s = open(p, encoding="utf-8").read()
if "lecVersMonoTexte" in s: print("déjà appliqué"); sys.exit(0)
def rep(o, n):
    global s
    assert s.count(o) == 1, o[:70]; s = s.replace(o, n)
rep("function lecIndexPhrase(tM) {",
"""function lecVersMonoTexte(tA) {                      // comme lecVersMono, mais pendant une musique : juste avant la coupure (le surlignement reste sur la dernière phrase dite)
  if (L.src !== "o" || !L.data) return tA;
  let retire = 0;
  for (const [m, r] of L.data.o) { const a = m + retire; if (tA < a) break; if (tA < a + r) return m - 0.06; retire += r; }
  return tA - retire;
}
function lecIndexPhrase(tM) {""")
rep("const i = lecIndexPhrase(lecVersMono(L.glisse ?", "const i = lecIndexPhrase(lecVersMonoTexte(L.glisse ?")
shutil.copyfile(p, p + ".avant_musique") if not os.path.exists(p + ".avant_musique") else None
open(p, "w", encoding="utf-8").write(s); print("appliqué")
