"""Run with Python 3 and Pillow; uses scalars only, no reference art, drawing or user data."""
from pathlib import Path
import runpy
import unittest

measure = runpy.run_path(str(Path(__file__).with_name("measure-directional-proportions.py")))

class HeadMeasureTests(unittest.TestCase):
    def test_warm_collar_and_specular_fringe_are_not_hair(self):
        hair = measure["hair_pixel"]
        self.assertTrue(hair(202, 22, 0, 255))
        self.assertTrue(hair(148, 47, 36, 255))
        self.assertFalse(hair(201, 153, 20, 255))
        self.assertFalse(hair(236, 160, 140, 255))
        self.assertFalse(hair(134, 20, 3, 4))

    def test_one_pixel_flyaways_cannot_change_the_crown_or_chin(self):
        self.assertEqual(measure["supported_range"]([0, 1, 2, 8, 18, 6, 4, 1, 0]), (3, 7))
        with self.assertRaises(ValueError):
            measure["supported_range"]([1, 0, 2, 1])

if __name__ == "__main__":
    unittest.main()
