"""Test only: families the other cars do not use."""
CAR = dict(base='hatch', name='Mix B', maker='Daon', year=2022, colour='#8a9096',
 lamps=lampset.bar(.72, .016, .74), openings=[grilleset.bars('low', [(-.45, .28, .02), (.45, .28, .02), (.45, .42, .02), (-.45, .42, .02)], frame=('chrome', .010)), grilleset.panel('mid', [(-.42, .50, .02), (.42, .50, .02), (.42, .60, .02), (-.42, .60, .02)])],
 tails=tailset.bar(.86, .030, .76), spoiler=dict(kind='gt', at=3.10, width=.70, height=1.50), handles=dict(kind='flush', at=[(1.45, .84)]), cut=dict(doors=[[(.55, .26, .06), (1.62, .26, .06), (1.66, .60), (1.62, 1.60), (.35, 1.60), (.52, .80, .4)]]),
 wheels=dict(front=dict(style=wheelset.spokes(6, cap='nut', twist=.25)), rear=dict(style=wheelset.spokes(3, cap='spinner', wide=.06))), aerial=dict(l=2.6, kind='whip'), rack={'from': 1.2, 'to': 2.7}, exhaust=None)
