# RECREATE BENCHMARK, step 1: the existing free analyser (scripts/blockyWorlds/shotlib/analyse.py: ffmpeg scene cuts,
# tracked camera moves, keyframes, faster-whisper word timings) pointed at the PRIVATE recreate folder instead of the
# study inbox. The analyser file itself is not changed.
#   python scripts/threejsEngine/recreate/analyse_ref.py [analyse.py options]
import importlib.util, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
spec = importlib.util.spec_from_file_location("shotlib_analyse", os.path.join(ROOT, "scripts", "blockyWorlds", "shotlib", "analyse.py"))
A = importlib.util.module_from_spec(spec)
spec.loader.exec_module(A)
REC = os.path.join(ROOT, "reference", "blocky-worlds", "threejs", "recreate")
A.SRC = os.path.join(REC, "ref")
A.OUT = os.path.join(REC, "analysis")
sys.argv = [sys.argv[0]] + sys.argv[1:]
A.main()
