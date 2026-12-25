import fleet_a
D = fleet_a.D
BODIES = {
 'rh-saloon88': dict(title='box-flared two-door touring saloon, 1988', cars=['reinhalt-r20']),
 'saloon04': dict(title='rear-drive four-door saloon, 2001 to 2007', cars=['reinhalt-r35', 'reinhalt-r50', 'barrimal-larrikin-ss']),
 'saloon83': dict(title='upright three-box four-door, 1982 to 1984', cars=['norrvik-24-turbo', 'barrimal-larrikin-v8']),
 'saloon01': dict(title='compact four-door on a front-drive layout, 2001', cars=['norrvik-fjell-rx', 'zelenka-oktan-1-8t']),
 'zl-rear83': dict(title='rear-engined four-door, 1983', cars=['zelenka-130-r']),
 'nv-ev21': dict(title='electric saloon, 2021', cars=['norrvik-polhem']),
}
import fleet_b
BODIES.update({
 'tsubame87': dict(title='light rear-drive hatch coupe, 1987', cars=['shirogane-tsubame-1-6']),
 'soft93': dict(title='soft-formed 2+2 fastback, 1993 to 1999', cars=['shirogane-hibari-r', 'daon-hwasal-2-0']),
 'gt07': dict(title='long-bonnet V8 coupe, 2005 to 2009', cars=['wrenfield-peregrine', 'stallard-meridian-c']),
 'ev-cross22': dict(title='tall electric five-door, 2022 to 2023', cars=['stallard-dynamo', 'daon-bitgoe-e']),
 'skagen72': dict(title='chrome-era fastback coupe, 1972', cars=['norrvik-skagen']),
 'taeyang18': dict(title='long four-door fastback, 2018', cars=['daon-taeyang-3-3t']),
})
BODIES.update({
 'hatch87': dict(title='square three-door hot hatch, 1984 to 1991', cars=['reinhalt-kompakt-i', 'auvrel-mistral-16s']),
 'hatch02': dict(title='round small hatch, 1999 to 2008', cars=['auvrel-lutin-rs', 'barrimal-skink', 'daon-nabi']),
 'hatch19': dict(title='five-door hot hatch, 2019 (the modeller draws the Mistral Trophee himself)', cars=['daon-geum-n', 'auvrel-mistral-trophee']),
 'glace18': dict(title='ice racer cut from the 2019 hatch', cars=['auvrel-mistral-glace']),
 'city95': dict(title='small city car, 1994 to 1996', cars=['auvrel-piaf-1-2', 'zelenka-mravenec']),
 'finch65': dict(title='ten-inch-wheel baby car, 1965', cars=['wrenfield-finch']),
 'kei98': dict(title='tall 660 box, 1998', cars=['shirogane-kodama-660']),
 'ev-small22': dict(title='small electric five-door, 2022 to 2023', cars=['daon-nabi-e', 'auvrel-eclat']),
 'estate95': dict(title='fast estate, 1995 to 1996', cars=['reinhalt-r27-touring', 'norrvik-85-r']),
 'n1-95': dict(title='touring-car estate cut from the 1995 estate', cars=['norrvik-n1-touring']),
 'estate17': dict(title='fast family estate, 2017', cars=['zelenka-oktan-rs']),
})
import fleet_c
BODIES.update({
 'coupe99': dict(title='square-shouldered notchback coupe, 1999 to 2000', cars=['shirogane-tsubame-spec-s', 'shirogane-raiden-gt']),
 'raiden11': dict(title='all-wheel-drive super coupe, 2011', cars=['shirogane-raiden-gt-x']),
 'gt-front17': dict(title='front-engined V12 coupe, 2017 (exists as "coupe")', cars=['torvani-imperatrice']),
 'cigale71': dict(title='tiny rear-engined berlinetta, 1971 (the modeller draws this himself)', cars=['auvrel-cigale-1600']),
 'elf73': dict(title='rear-engined coupe, 1973', cars=['reinhalt-elf-2-7']),
 'elf12': dict(title='rear-engined coupe, 2012', cars=['reinhalt-elf-s']),
 'merlin63': dict(title='long-nosed grand tourer, 1963', cars=['wrenfield-merlin-e']),
 'velina67': dict(title='boat-tailed open two-seater, 1967', cars=['torvani-velina-1600']),
 'kaze94': dict(title='soft open two-seater, 1994', cars=['shirogane-kaze']),
 'linnet96': dict(title='mid-engined light open car, 1996', cars=['wrenfield-linnet']),
 'linnet12': dict(title='mid-engined light open car, 2012', cars=['wrenfield-linnet-r']),
 'midget16': dict(title='mid-engined 660 open car, 2016', cars=['shirogane-kodama-midget']),
 'rattler96': dict(title='side-pipe V10 open car, 1996', cars=['stallard-rattler']),
 'saetta78': dict(title='wedge berlinetta, 1978', cars=['torvani-saetta']),
 'wedge90': dict(title='wide wedge, 1988 to 1991', cars=['torvani-tempesta-v12', 'zelenka-drak']),
 'falchetto10': dict(title='mid-engined V8 berlinetta, 2010', cars=['torvani-falchetto']),
 'mid19': dict(title='mid-engined turbo and hybrid supercar, 2018 to 2021', cars=['wrenfield-osprey', 'torvani-aurora']),
 'vidar16': dict(title='visor-screen hypercar, 2016', cars=['norrvik-vidar']),
 'muscle70': dict(title='two-door V8, 1969 to 1971', cars=['stallard-drover-302', 'stallard-drover-428', 'barrimal-goanna']),
 'muscle17': dict(title='modern two-door V8, 2015 to 2020', cars=['stallard-drover-gt', 'stallard-drover-hellion']),
})
import fleet_d
BODIES.update({
 'elf-pokal19': dict(title='rear-engined GT racer, 2019 (derived from elf12)', cars=['reinhalt-elf-pokal']),
 'gtr-front17': dict(title='front-engined GT racer, 2015 to 2018 (derived from raiden11, gt07 and gt-front17)', cars=['shirogane-raiden-lm', 'wrenfield-peregrine-gte', 'stallard-meridian-c-r']),
 'ostra16': dict(title='mid-engined GT racer, 2016 (exists as "ostra")', cars=['torvani-falchetto-gtc']),
 'thousand18': dict(title='V8 touring car, 2018 (derived from saloon04)', cars=['barrimal-larrikin-thousand']),
 'p5-71': dict(title='closed sports racer, 1971', cars=['torvani-p5']),
 'wr9-88': dict(title='long-tailed closed prototype, 1988', cars=['wrenfield-wr-9']),
 'lmp03': dict(title='open prototype, 2003 to 2010', cars=['reinhalt-rl-2', 'zelenka-zp-1']),
 'volta24': dict(title='electric closed prototype with fin, 2024', cars=['daon-volta-lm']),
})
import fleet_e   # second look at faces and tails
