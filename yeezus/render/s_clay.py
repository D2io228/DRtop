import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from lib import *; from head import head
reset('#202020', .4); v, f, n = head(.03)
o = big_mesh(v, f, mat('p', '#d8d2c8', .6), smooth=True)
o2 = big_mesh(v, f, mat('p2', '#d8d2c8', .6), smooth=True); o2.location = (3.6, 0, 0); o2.rotation_euler = (0, 0, math.radians(48))
area((-4, -5, 4), (0, 0, 0), 3, 600); area((6, 1, 2), (2, 0, 0), 2, 400, '#aac0ff')
camera((1.8, -13, -.4), (1.8, 0, -.6), 75); render('clay', 64, 1600, 1100, scale=.5)
