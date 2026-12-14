"""python3 -m unittest discover tests"""
import time
import unittest

from xrigpanel import curves as C


class FakeCfg:
    def __init__(self, curves): self.data = {"curves": curves}
    def get(self): return self.data
    def save(self, new): self.data.update(new)


class FakeEngine:
    def __init__(self, curves):
        self.cfg, self.writes = FakeCfg(curves), []
        import threading; self.lock = threading.Lock()
        self.state = {"devices": []}
    def act(self, dev, ctl, value, from_curve=False): self.writes.append(value); return "ok"


DEV = [{"id": "hw:nct", "controls": [{"id": "pwm1", "type": "range", "min": 0, "max": 100, "auto": True}]}]
CURVE = {"hw:nct::pwm1": {"source": "pump/liquid", "points": [[30, 30], [40, 60], [50, 100]], "hyst": 3}}


def run(cv, eng, temp, now):
    cv.tick(DEV, {} if temp is None else {"pump/liquid": temp}, now)
    for _ in range(50):
        if not any(s["busy"] for s in cv.st.values()): break
        time.sleep(0.01)
    return eng.writes[-1] if eng.writes else None


class T(unittest.TestCase):
    def test_interp(self):
        p = CURVE["hw:nct::pwm1"]["points"]
        self.assertEqual(C.interp(p, 20), 30)
        self.assertEqual(C.interp(p, 35), 45)
        self.assertEqual(C.interp(p, 70), 100)

    def test_hysteresis_and_failsafe(self):
        eng = FakeEngine(dict(CURVE)); cv = C.Curves(eng)
        self.assertEqual(run(cv, eng, 35, 0), 45)
        self.assertEqual(run(cv, eng, 40, 2), 60)      # sube al momento
        self.assertEqual(run(cv, eng, 38, 4), 60)      # baja 2 °C < hyst: se mantiene
        self.assertEqual(run(cv, eng, 36, 6), 48)      # baja 4 °C: ahora sí
        n = len(eng.writes)
        run(cv, eng, None, 8)                          # una lectura perdida: espera
        self.assertEqual(len(eng.writes), n)
        self.assertEqual(run(cv, eng, None, 20), 100)  # sin lectura: al 100 %
        self.assertTrue(cv.status()["hw:nct::pwm1"]["failsafe"])

    def test_release_on_remove(self):
        eng = FakeEngine(dict(CURVE)); cv = C.Curves(eng)
        run(cv, eng, 35, 0)
        eng.cfg.data["curves"] = {}
        run(cv, eng, 35, 2); time.sleep(0.05)
        self.assertEqual(eng.writes[-1], "auto")

    def test_validate(self):
        C.validate(CURVE)
        for bad in ({"x": {}}, {"a::b": {"source": "s/t", "points": [[50, 10], [40, 20]]}},
                    {"a::b": {"source": "s/t", "points": [[40, 200], [50, 20]]}}, {"a::b": {"source": "s/t", "points": [[40, 20]]}}):
            with self.assertRaises(ValueError):
                C.validate(bad)


if __name__ == "__main__":
    unittest.main()
