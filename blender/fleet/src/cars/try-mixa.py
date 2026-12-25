"""Test only: families the other cars do not use."""
CAR = dict(base='hatch', name='Mix A', maker='Zelenka', year=1986, colour='#1e5aa8',
 lamps=lampset.popup(-.52, -.34, .42, .66, 0, low=(.46, .70, .52, .59)), openings=[grilleset.egg('mid', [(-.36, .55, .02), (.36, .55, .02), (.36, .66, .02), (-.36, .66, .02)])],
 tails=tailset.ring(.52, .80, .055)+tailset.ring(.68, .81, .055), mirror=dict(kind='square', at=(.80, .60, 1.01), mat='trim'), wipers=dict(rear=None), strips=[dict(line=[(-.26, .49), (.26, .49)], tall=.012, out=.006, mat='chrome', view='front', round=True)],
 spoiler=dict(kind='duck', at=3.36, width=.60), handles=dict(kind='flap', at=[(1.45, .82)], mat='trim'), cut=dict(doors=[[(.55, .26, .06), (1.62, .26, .06), (1.66, .60), (1.62, 1.60), (.35, 1.60), (.52, .80, .4)]]),
 wheels=dict(front=dict(style=wheelset.wire()), rear=dict(style=wheelset.disc()), white=(.35, .60)), exhaust=dict(shape='rect', size=(.05, .03)), cabin_=dict(style='old', seats='normal'))
