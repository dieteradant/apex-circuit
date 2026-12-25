// One-off drafting tool used to write the first version of src/data/cars.ts.
// The game never runs this; edit cars.ts directly to add or change a car.
import { writeFileSync } from 'node:fs';
// maker, name, year, class, price, hp, rpm@power, redline, kg, front%, drive, gears, CdA, ClA, grip, engine, asp, [body, L, W, H, WB, rim, extras], colours, frontShare
const R = [
['auvrel','Piaf 1.2',1996,'City',6800,75,5800,6400,930,.61,'FF',5,.66,-.03,.93,'i4','NA',['city',3.44,1.63,1.42,2.35,.275,{round:2.4}],['#e8c33a','#3d7fb5','#e9e9e4']],
['auvrel','Mistral 16S',1991,'Hot Hatch',13800,158,6600,7300,980,.62,'FF',5,.62,0,1.0,'i4','NA',['hatch',3.76,1.64,1.38,2.42,.288,{round:3.6,flare:.03,spoiler:'roof',lights:'square'}],['#b8232a','#e9e9e4','#24405f']],
['auvrel','Lutin RS',2004,'Hot Hatch',17500,182,6500,7500,1085,.62,'FF',6,.68,.02,1.03,'i4','NA',['hatch',3.84,1.69,1.42,2.48,.3,{round:2.5,spoiler:'roof',flare:.03}],['#e8c33a','#2456a8','#1c1d20']],
['auvrel','Mistral Trophée',2019,'Hot Hatch',41000,300,6000,7000,1375,.63,'FF',6,.73,.1,1.1,'i4','Turbo',['hatch',4.38,1.87,1.44,2.67,.325,{spoiler:'roof',flare:.045,lights:'slim',grille:'wide',wheel:5}],['#e07b1f','#dfe2e4','#1c1d20']],
['auvrel','Cigale 1600',1971,'Classic',58000,125,6000,6800,710,.43,'RR',5,.52,-.02,.92,'i4','NA',['classic',3.85,1.52,1.13,2.1,.29,{round:2.1,lights:'round',tail:'round',cabin:[.31,.45,.6,.9],grille:'none',wheel:6}],['#2456a8','#e9e9e4','#b8232a']],
['auvrel','Éclat',2023,'Electric',34000,218,0,14000,1480,.58,'FF',1,.67,0,1.0,'electric','Electric',['monovolume',4.1,1.79,1.53,2.6,.33,{lights:'bar',tail:'bar',grille:'none',wheel:7}],['#7fb7a8','#e9e9e4','#37424f']],
['auvrel','Mistral Glace',2018,'GT Race',145000,350,6500,7200,1130,.61,'FF',6,.78,.75,1.42,'i4','Turbo',['gt',4.36,1.95,1.36,2.67,.325,{cabin:[.27,.42,.8,.97],spoiler:'gt',stripe:true,wheel:8}],['#e8c33a','#e9e9e4','#2456a8']],

['shirogane','Kodama 660',1998,'City',5900,64,6500,7600,700,.6,'FF',5,.62,-.02,.9,'i3','Turbo',['kei',3.3,1.4,1.5,2.36,.262,{round:5,lights:'square'}],['#e9e9e4','#7a9cc4','#6d2f3a']],
['shirogane','Tsubame 1.6',1987,'Coupe',11500,130,6600,7600,940,.53,'FR',5,.6,-.02,.96,'i4','NA',['fastback',4.18,1.63,1.33,2.4,.288,{round:4.6,lights:'popup',spoiler:'duck'}],['#e9e9e4','#b8232a','#2a2c30']],
['shirogane','Kaze',1994,'Roadster',12800,133,6500,7200,990,.51,'FR',5,.6,-.02,.98,'i4','NA',['roadster',3.95,1.68,1.23,2.27,.29,{round:2.2,lights:'popup',tail:'slim',grille:'mouth',wheel:4}],['#b8232a','#23513f','#e9e9e4']],
['shirogane','Kodama Midget',2016,'Roadster',14900,64,6000,7700,830,.45,'MR',6,.58,-.01,.97,'i3','Turbo',['roadster',3.4,1.48,1.18,2.29,.275,{round:3.5,lights:'slim',cabin:[.27,.4,.6,.68]}],['#e8c33a','#e9e9e4','#c0392b']],
['shirogane','Tsubame Spec-S',2000,'Coupe',29500,250,6400,7300,1240,.55,'FR',6,.64,.06,1.04,'i4','Turbo',['coupe',4.44,1.7,1.29,2.53,.312,{round:3,spoiler:'wing',lights:'square',flare:.03}],['#7a9cc4','#e9e9e4','#2a2c30']],
['shirogane','Hibari R',1993,'Coupe',39000,276,6600,8000,1270,.5,'FR',5,.56,.05,1.05,'rotary','Turbo',['fastback',4.29,1.76,1.23,2.43,.315,{round:2,lights:'popup',spoiler:'wing',grille:'mouth'}],['#e8c33a','#a51d2d','#e9e9e4']],
['shirogane','Raiden GT',1999,'Coupe',62000,330,6800,8000,1540,.55,'AWD',6,.7,.14,1.09,'i6','Turbo',['coupe',4.6,1.79,1.36,2.67,.33,{round:4.4,spoiler:'wing',flare:.04,tail:'ring',wheel:5}],['#2456a8','#dfe2e4','#4a2a6d'],.32],
['shirogane','Raiden GT-X',2011,'Supercar',128000,550,6400,7100,1735,.54,'AWD',6,.62,.28,1.16,'v6','Turbo',['coupe',4.67,1.9,1.37,2.78,.35,{round:3.6,spoiler:'wing',flare:.05,lights:'slim',tail:'ring',scoop:true,wheel:5}],['#8d9399','#a51d2d','#e9e9e4'],.4],
['shirogane','Raiden LM',2015,'GT Race',480000,560,6600,7300,1250,.52,'FR',6,.86,1.75,1.52,'v6','Turbo',['gt',4.75,2.02,1.27,2.78,.35,{spoiler:'gt',tail:'ring',stripe:true,wheel:8}],['#e9e9e4','#2456a8','#1c1d20']],

['reinhalt','Kompakt i',1984,'Hot Hatch',10400,112,5800,6500,870,.62,'FF',5,.63,-.02,.97,'i4','NA',['hatch',3.82,1.63,1.4,2.4,.285,{round:4.6,lights:'round',grille:'slot',tail:'block',spoiler:'roof',wheel:3}],['#1c1d20','#b8232a','#dfe2e4']],
['reinhalt','R20',1988,'Sports Sedan',24000,192,6750,7300,1200,.52,'FR',5,.64,.03,1.0,'i4','NA',['sedan',4.35,1.68,1.37,2.56,.305,{round:4.8,flare:.045,spoiler:'wing',wheel:3}],['#b8232a','#dfe2e4','#1c1d20']],
['reinhalt','R27 Touring',1995,'Sports Sedan',52000,315,6500,7000,1595,.57,'AWD',6,.72,.05,1.05,'i5','Turbo',['wagon',4.51,1.7,1.39,2.61,.315,{round:4,lights:'square',tail:'bar',flare:.03,roofRack:true,wheel:3}],['#2456a8','#dfe2e4','#1c1d20'],.5],
['reinhalt','R35',2001,'Sports Sedan',44000,321,7400,8000,1530,.51,'FR',6,.67,.06,1.07,'i6','NA',['sedan',4.49,1.78,1.37,2.73,.325,{round:3.4,flare:.03,wheel:3}],['#dfe2e4','#37424f','#b8232a']],
['reinhalt','R50',2006,'Sports Sedan',82000,507,7750,8300,1755,.52,'FR',7,.7,.08,1.09,'v10','NA',['sedan',4.86,1.85,1.47,2.89,.34,{round:3,lights:'wrap',flare:.03,wheel:5}],['#37424f','#dfe2e4','#1c1d20']],
['reinhalt','Elf 2.7',1973,'Classic',118000,210,6300,7300,1000,.41,'RR',5,.62,.05,1.0,'f6','NA',['classic',4.15,1.65,1.3,2.27,.31,{round:2.1,lights:'round',tail:'slim',spoiler:'duck',cabin:[.31,.43,.58,.92],grille:'none',flare:.03,wheel:6}],['#e9e9e4','#e07b1f','#23513f']],
['reinhalt','Elf S',2012,'Coupe',104000,400,7400,7800,1430,.39,'RR',7,.6,.08,1.13,'f6','NA',['classic',4.49,1.81,1.3,2.45,.343,{round:2.2,lights:'round',tail:'slim',cabin:[.3,.43,.58,.92],grille:'none',spoiler:'lip',flare:.04,wheel:5}],['#dfe2e4','#b8232a','#1c1d20']],
['reinhalt','Elf Pokal',2019,'GT Race',465000,510,8200,9000,1220,.41,'RR',6,.84,1.65,1.53,'f6','NA',['gt',4.56,2.04,1.25,2.46,.35,{round:2.2,cabin:[.3,.43,.58,.92],lights:'round',tail:'slim',spoiler:'gt',stripe:true,grille:'none',wheel:8}],['#e9e9e4','#b8232a','#23513f']],
['reinhalt','RL-2',2003,'Prototype',1450000,640,6800,7400,900,.45,'MR',6,.78,3.1,1.62,'v8f','Turbo',['prototype',4.65,2.0,1.02,2.73,.35,{lights:'twin',wheel:8,stripe:true}],['#dfe2e4','#b8232a','#1c1d20']],

['torvani','Velina 1600',1967,'Roadster',31000,110,6000,6700,950,.52,'FR',5,.58,-.03,.89,'i4','NA',['roadster',4.1,1.6,1.22,2.25,.295,{round:2.1,lights:'round',tail:'slim',grille:'egg',wheel:6}],['#b8232a','#e9e9e4','#e8c33a']],
['torvani','Saetta',1978,'Supercar',76000,255,7600,8200,1290,.42,'MR',5,.58,.05,1.03,'v8f','NA',['supercar',4.23,1.72,1.12,2.34,.32,{round:3.4,lights:'popup',tail:'round',wheel:4}],['#b8232a','#e8c33a','#1c1d20']],
['torvani','Tempesta V12',1988,'Supercar',215000,455,7000,7700,1490,.42,'MR',5,.64,.22,1.08,'v12','NA',['supercar',4.14,2.0,1.07,2.5,.335,{round:4.8,lights:'popup',flare:.06,spoiler:'wing',tail:'block',wheel:4}],['#e9e9e4','#b8232a','#1c1d20']],
['torvani','Falchetto',2010,'Supercar',232000,570,9000,9200,1385,.42,'MR',7,.62,.35,1.19,'v8f','NA',['supercar',4.53,1.94,1.21,2.65,.345,{round:2.5,tail:'round',flare:.04,wheel:5}],['#c4161c','#e8c33a','#e9e9e4']],
['torvani','Imperatrice',2017,'Supercar',340000,790,8500,8900,1590,.47,'FR',7,.65,.4,1.21,'v12','NA',['coupe',4.66,1.97,1.28,2.72,.355,{round:2.3,hood:.72,cabin:[.38,.5,.62,.88],lights:'slim',tail:'round',grille:'egg',flare:.05,wheel:5}],['#8e1118','#37424f','#dfe2e4']],
['torvani','Aurora',2021,'Supercar',890000,986,7500,8000,1570,.44,'AWD',8,.64,.75,1.27,'v8f','Turbo',['supercar',4.71,1.97,1.19,2.65,.355,{round:2.6,lights:'slim',tail:'ring',flare:.05,spoiler:'lip',scoop:true,wheel:7}],['#c4161c','#1c1d20','#dfe2e4'],.25],
['torvani','Falchetto GTC',2016,'GT Race',520000,540,8000,8800,1230,.42,'MR',6,.82,1.8,1.54,'v8f','NA',['gt',4.56,2.03,1.18,2.68,.35,{cabin:[.27,.42,.56,.86],round:2.6,spoiler:'gt',tail:'round',stripe:true,wheel:8}],['#c4161c','#e9e9e4','#e8c33a']],
['torvani','P5',1971,'Prototype',1900000,610,8800,9200,880,.4,'MR',5,.6,1.35,1.46,'v12','NA',['prototype',4.36,1.98,.98,2.4,.345,{lights:'round',spoiler:'lip',tail:'round',wheel:6}],['#c4161c','#2456a8','#e9e9e4']],

['wrenfield','Finch',1965,'Classic',14500,76,6000,6800,650,.62,'FF',4,.6,-.02,.92,'i4','NA',['city',3.05,1.41,1.35,2.03,.25,{round:2.6,lights:'round',tail:'slim',grille:'bars',flare:.03,wheel:6}],['#23513f','#b8232a','#e9e9e4']],
['wrenfield','Merlin E',1963,'Classic',142000,265,5500,6000,1230,.51,'FR',4,.56,-.04,.92,'i6','NA',['classic',4.45,1.66,1.22,2.44,.325,{round:2.05,hood:.62,cabin:[.44,.54,.62,.93],lights:'round',grille:'egg',tail:'slim',wheel:6}],['#23513f','#7a9cc4','#8e1118']],
['wrenfield','Linnet',1996,'Roadster',27000,120,5700,7000,725,.39,'MR',5,.6,.01,1.06,'i4','NA',['roadster',3.72,1.72,1.12,2.3,.295,{round:2.3,cabin:[.3,.42,.6,.68],lights:'round',tail:'round',wheel:4}],['#23513f','#e8c33a','#7a9cc4']],
['wrenfield','Peregrine',2005,'Coupe',88000,420,7000,7500,1630,.49,'FR',6,.66,.06,1.09,'v8f','NA',['fastback',4.38,1.87,1.26,2.6,.345,{round:2.3,hood:.7,grille:'shield',lights:'slim',tail:'slim',flare:.04,wheel:5}],['#37424f','#23513f','#dfe2e4']],
['wrenfield','Linnet R',2012,'Roadster',58000,260,7800,8500,930,.39,'MR',6,.66,.3,1.15,'i4','Super',['roadster',3.9,1.75,1.13,2.3,.305,{round:2.8,cabin:[.3,.42,.6,.68],lights:'twin',tail:'round',spoiler:'wing',wheel:5}],['#e07b1f','#1c1d20','#e8c33a']],
['wrenfield','Osprey',2018,'Supercar',265000,710,7500,8100,1420,.42,'MR',7,.61,.55,1.23,'v8f','Turbo',['supercar',4.54,1.93,1.2,2.67,.35,{round:2.4,lights:'slim',tail:'slim',flare:.04,spoiler:'lip',wheel:7}],['#e07b1f','#2456a8','#1c1d20']],
['wrenfield','Peregrine GTE',2017,'GT Race',490000,535,7000,7600,1245,.49,'FR',6,.85,1.75,1.52,'v8f','NA',['gt',4.6,2.03,1.24,2.68,.35,{round:2.4,lights:'slim',grille:'shield',spoiler:'gt',stripe:true,wheel:8}],['#1d4d44','#e9e9e4','#e07b1f']],
['wrenfield','WR-9',1988,'Prototype',1650000,700,7200,7800,890,.43,'MR',5,.74,3.0,1.58,'v12','NA',['prototype',4.8,2.0,1.03,2.72,.35,{lights:'bar',tail:'slim',wheel:8,stripe:true}],['#4a2a6d','#23513f','#e9e9e4']],

['stallard','Drover 302',1969,'Muscle',38000,290,5800,6500,1460,.56,'FR',4,.79,-.05,.93,'v8x','NA',['muscle',4.75,1.82,1.28,2.74,.335,{lights:'round',scoop:true,stripe:true,tail:'tri',spoiler:'duck'}],['#e07b1f','#1c1d20','#2456a8']],
['stallard','Drover 428',1970,'Muscle',64000,370,5200,5900,1690,.58,'FR',4,.82,-.05,.92,'v8x','NA',['muscle',4.86,1.88,1.3,2.79,.34,{lights:'twin',scoop:true,spoiler:'wing',flare:.03}],['#8e1118','#e8c33a','#23513f']],
['stallard','Rattler',1996,'Roadster',79000,415,5200,6000,1530,.5,'FR',6,.78,.02,1.05,'v10','NA',['roadster',4.45,1.92,1.12,2.44,.34,{round:2.2,cabin:[.46,.56,.72,.78],hood:.72,lights:'wrap',grille:'mouth',stripe:true,flare:.04}],['#c4161c','#2456a8','#1c1d20']],
['stallard','Meridian C',2009,'Coupe',56000,430,5900,6600,1455,.51,'FR',6,.61,.05,1.1,'v8x','NA',['fastback',4.44,1.84,1.24,2.69,.34,{round:2.7,lights:'wrap',tail:'round',grille:'mouth',flare:.03}],['#e8c33a','#1c1d20','#dfe2e4']],
['stallard','Drover GT',2015,'Muscle',43500,435,6500,7000,1690,.53,'FR',6,.76,.03,1.03,'v8x','NA',['muscle',4.78,1.91,1.38,2.72,.35,{round:3.4,lights:'slim',tail:'tri'}],['#c4161c','#37424f','#e8c33a']],
['stallard','Drover Hellion',2020,'Muscle',92000,760,6300,6800,1890,.56,'FR',8,.84,.1,1.07,'v8x','Super',['muscle',4.89,1.98,1.42,2.95,.36,{round:3.8,lights:'slim',scoop:true,flare:.06,spoiler:'lip',stripe:true,wheel:5}],['#4a2a6d','#e07b1f','#1c1d20']],
['stallard','Dynamo',2022,'Electric',61000,480,0,14500,2050,.49,'AWD',1,.77,.03,1.05,'electric','Electric',['fastback',4.72,1.88,1.6,2.98,.36,{lights:'slim',tail:'tri',grille:'none',wheel:7}],['#c4161c','#dfe2e4','#1c1d20'],.45],
['stallard','Meridian C-R',2018,'GT Race',455000,505,6300,7100,1245,.5,'FR',6,.84,1.72,1.52,'v8x','NA',['gt',4.61,2.03,1.2,2.71,.35,{round:2.8,lights:'wrap',tail:'round',spoiler:'gt',stripe:true,wheel:8}],['#e8c33a','#1c1d20','#e9e9e4']],

['norrvik','Skagen',1972,'Classic',27500,124,6000,6500,1130,.53,'FR',4,.62,-.02,.9,'i4','NA',['fastback',4.35,1.7,1.28,2.45,.31,{round:2.3,lights:'round',tail:'slim',grille:'egg',wheel:6}],['#e9e9e4','#b8232a','#7a9cc4']],
['norrvik','24 Turbo',1984,'Sports Sedan',9800,155,5500,6200,1310,.53,'FR',5,.75,-.01,.94,'i4','Turbo',['sedan',4.79,1.71,1.43,2.65,.31,{round:6.5}],['#37424f','#dfe2e4','#6d2f3a']],
['norrvik','N1 Touring',1995,'GT Race',138000,290,8200,8700,975,.63,'FF',6,.74,.6,1.4,'i5','NA',['wagon',4.7,1.8,1.35,2.67,.31,{round:5.5,lights:'square',spoiler:'roof',flare:.05,stripe:true,wheel:8}],['#e9e9e4','#2456a8','#e8c33a']],
['norrvik','85 R',1996,'Sports Sedan',21500,250,5600,6300,1520,.59,'AWD',5,.72,.01,1.0,'i5','Turbo',['wagon',4.71,1.76,1.44,2.66,.318,{round:5.8,roofRack:true}],['#e8c33a','#8e1118','#1c1d20'],.6],
['norrvik','Fjell RX',2001,'Sports Sedan',36500,280,6400,7200,1390,.58,'AWD',5,.74,.12,1.06,'i4','Turbo',['sedan',4.4,1.77,1.44,2.53,.318,{round:4.2,scoop:true,spoiler:'wing',flare:.045,wheel:1}],['#2456a8','#dfe2e4','#e8c33a'],.5],
['norrvik','Vidar',2016,'Supercar',1250000,1160,7800,8300,1395,.43,'MR',7,.63,.85,1.28,'v8f','Super',['supercar',4.5,2.05,1.12,2.66,.355,{round:2.5,lights:'slim',tail:'round',flare:.06,spoiler:'wing',wheel:7}],['#dfe2e4','#e07b1f','#1c1d20']],
['norrvik','Polhem',2021,'Electric',64000,476,0,15000,2110,.5,'AWD',1,.7,.02,1.05,'electric','Electric',['sedan',4.61,1.86,1.48,2.74,.355,{round:4.4,lights:'tri',tail:'bar',grille:'none',wheel:7}],['#e9e9e4','#37424f','#23513f'],.48],

['barrimal','Goanna',1971,'Muscle',72000,300,5400,6200,1520,.55,'FR',4,.77,-.04,.95,'v8x','NA',['muscle',4.62,1.88,1.35,2.82,.335,{round:3.2,lights:'twin',stripe:true,spoiler:'duck',grille:'bars'}],['#e8c33a','#e07b1f','#23513f']],
['barrimal','Larrikin V8',1982,'Muscle',19500,240,5200,5800,1430,.56,'FR',4,.77,-.02,.95,'v8x','NA',['sedan',4.71,1.72,1.37,2.67,.325,{round:5,lights:'square',spoiler:'wing',flare:.05,scoop:true}],['#e9e9e4','#c4161c','#23513f']],
['barrimal','Skink',1999,'Hot Hatch',8900,138,6300,7000,1050,.63,'FF',5,.66,0,.98,'i4','NA',['hatch',3.9,1.68,1.4,2.44,.29,{round:2.6,spoiler:'roof'}],['#6fae3f','#e9e9e4','#c4161c']],
['barrimal','Larrikin SS',2007,'Sports Sedan',34000,405,6000,6600,1780,.53,'FR',6,.76,.02,1.03,'v8x','NA',['sedan',4.89,1.9,1.47,2.92,.345,{round:3.2,flare:.03,spoiler:'lip'}],['#e07b1f','#4a2a6d','#1c1d20']],
['barrimal','Larrikin Thousand',2018,'GT Race',430000,640,7300,7700,1395,.52,'FR',6,.9,1.35,1.5,'v8x','NA',['gt',4.9,1.98,1.32,2.82,.35,{round:3.4,cabin:[.32,.46,.68,.86],lights:'wrap',spoiler:'gt',stripe:true,wheel:8}],['#c4161c','#2456a8','#e9e9e4']],

['zelenka','130 R',1983,'Classic',9200,105,6200,7000,870,.4,'RR',5,.68,-.03,.91,'i4','NA',['sedan',4.17,1.63,1.36,2.4,.288,{round:4.4,cabin:[.27,.41,.64,.86],lights:'square',grille:'none',spoiler:'duck'}],['#c4161c','#e9e9e4','#e8c33a']],
['zelenka','Mravenec',1994,'City',4900,54,5000,5800,830,.61,'FF',5,.67,-.02,.9,'i4','NA',['city',3.82,1.62,1.42,2.45,.272,{round:4,cabin:[.27,.4,.84,.98],lights:'square'}],['#6fae3f','#b8232a','#e9e9e4']],
['zelenka','Oktan 1.8T',2001,'Sports Sedan',14200,180,5600,6500,1340,.6,'FF',5,.65,0,1.0,'i4','Turbo',['sedan',4.51,1.73,1.43,2.51,.312,{round:2.8,lights:'wrap'}],['#23513f','#dfe2e4','#8e1118']],
['zelenka','Drak',1991,'Supercar',94000,305,6500,7100,1180,.41,'MR',5,.6,.12,1.07,'v8f','NA',['supercar',4.4,1.96,1.11,2.5,.325,{round:4.2,lights:'popup',tail:'bar',flare:.03}],['#c4161c','#1c1d20','#dfe2e4']],
['zelenka','ZP-1',2010,'Prototype',620000,440,7000,7800,760,.44,'MR',6,.8,2.3,1.55,'i4','Turbo',['prototype',4.4,1.9,1.05,2.6,.32,{lights:'round',wheel:8}],['#23513f','#e9e9e4','#e8c33a']],
['zelenka','Oktan RS',2017,'Hot Hatch',29000,245,5600,6600,1420,.61,'FF',6,.69,.04,1.05,'i4','Turbo',['wagon',4.68,1.81,1.45,2.68,.325,{round:3.6,lights:'tri',spoiler:'roof',roofRack:true,wheel:5}],['#6fae3f','#2456a8','#1c1d20']],

['daon','Hwasal 2.0',1999,'Coupe',8400,136,6000,6700,1180,.61,'FF',5,.63,0,.97,'i4','NA',['fastback',4.34,1.73,1.31,2.47,.3,{round:2.4,lights:'round',tail:'round',spoiler:'duck',grille:'mouth'}],['#e8c33a','#8d9399','#b8232a']],
['daon','Nabi',2008,'City',6200,78,6000,6500,930,.62,'FF',5,.67,-.02,.94,'i4','NA',['city',3.56,1.6,1.48,2.38,.28,{round:2.5,lights:'wrap',grille:'slot'}],['#7a9cc4','#e07b1f','#e9e9e4']],
['daon','Taeyang 3.3T',2018,'Sports Sedan',51000,365,6000,6700,1720,.53,'AWD',8,.67,.03,1.07,'v6','Turbo',['fastback',4.83,1.87,1.4,2.9,.342,{round:3,lights:'slim',tail:'bar',grille:'wide',flare:.03,wheel:5}],['#c4161c','#37424f','#e9e9e4'],.4],
['daon','Geum N',2019,'Hot Hatch',33000,276,6000,6800,1400,.63,'FF',6,.71,.07,1.09,'i4','Turbo',['hatch',4.34,1.79,1.45,2.65,.325,{round:3,lights:'slim',grille:'wide',spoiler:'roof',flare:.03,wheel:5}],['#7fb2d9','#e9e9e4','#1c1d20']],
['daon','Nabi E',2022,'Electric',21000,115,0,12000,1210,.57,'FF',1,.66,-.01,.96,'electric','Electric',['kei',3.6,1.61,1.57,2.58,.29,{round:3.6,lights:'round',tail:'round',grille:'none',wheel:7}],['#e8c33a','#7fb7a8','#e9e9e4']],
['daon','Bitgoe E',2023,'Electric',72000,641,0,17000,2210,.49,'AWD',1,.72,.12,1.12,'electric','Electric',['monovolume',4.72,1.94,1.55,3.0,.362,{round:4.6,lights:'square',tail:'block',spoiler:'roof',flare:.04,wheel:7}],['#7fb2d9','#8d9399','#e9e9e4'],.42],
['daon','Volta LM',2024,'Prototype',980000,680,0,18000,1080,.46,'AWD',1,.72,2.5,1.56,'electric','Electric',['prototype',4.7,2.0,1.04,2.8,.35,{lights:'bar',tail:'bar',wheel:7}],['#7fb2d9','#1c1d20','#e9e9e4'],.4],
];
const rnd = (v, s) => Math.round(v / s) * s, f = (v, d = 2) => +v.toFixed(d);
const out = [];
for (const r of R) {
  const [maker, name, year, cls, price, hp, rp, red, kg, front, drive, ng, cda, cla, grip, engine, asp, b, colors, fs] = r;
  const [type, length, width, height, wheelbase, rim, ex] = b;
  let torque;
  if (engine === 'electric') {
    const base = red * 0.36, T = (hp * 7121) / base;
    torque = [[0, rnd(T, 1)], [rnd(base, 50), rnd(T, 1)], ...[.5, .65, .8, .9].map((q) => [rnd(red * q, 50), rnd((hp * 7121) / (red * q), 1)]), [red, rnd((hp * 7121) / red * .93, 1)]];
  } else {
    const Tp = (hp * 7121) / rp, sh = asp === 'Turbo' ? [.46, 1.3] : engine === 'v8x' || engine === 'v10' && red < 7000 ? [.6, 1.24] : asp === 'Super' ? [.55, 1.14] : [.7, 1.12];
    const rt = rp * sh[0], Tk = Tp * sh[1], low = asp === 'Turbo' ? .5 : engine === 'v8x' ? .74 : .62;
    const pts = [[1000, Tk * low], [rt * .62, Tk * (asp === 'Turbo' ? .8 : .88)], [rt, Tk], [rt + (rp - rt) * .5, Math.min(Tk * .985, (hp * 7121 * .97) / (rt + (rp - rt) * .5) )], [rp, Tp], [red, (hp * 7121 * .93) / red]];
    torque = pts.map(([a, t]) => [rnd(a, 50), Math.round(t)]);
  }
  const vtop = Math.cbrt((hp * 745.7 * .9) / (.6 * cda)), race = cls === 'GT Race' || cls === 'Prototype';
  const vg = vtop * (race ? 1.0 : 1.05), wheelRpmTop = (vg / rim) * 9.5493;
  let gears, final;
  if (ng === 1) { final = 1; gears = [f(red / wheelRpmTop, 2)]; final = f(1, 2); }
  else {
    const hpt = hp / (kg / 1000), v1 = (race ? 26 : 12.5 + Math.min(hpt, 700) * .016) , topTot = red * .985 / wheelRpmTop, firstTot = red / ((v1 / rim) * 9.5493);
    final = f(race ? 3.6 : engine === 'v8x' ? 3.45 : 4.05, 2);
    const g1 = firstTot / final, gn = topTot / final;
    gears = Array.from({ length: ng }, (_, i) => { const u = i / (ng - 1); return f(g1 * (gn / g1) ** (u ** .84), 3); });
  }
  const slug = `${maker}-${name}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  out.push({ id: slug, name, maker, year, cls, price, power: hp, torque, redline: red, weight: kg, front, drive, ...(fs ? { frontShare: fs } : {}), gears, final, drag: cda, downforce: cla, grip, engine, aspiration: asp, body: { type, length, width, height, wheelbase, rim, ...ex }, colors });
}
const js = (v) => JSON.stringify(v).replace(/"([a-zA-Z]+)":/g, '$1: ').replace(/,/g, ', ').replace(/"/g, "'");
let s = `import type { CarSpec } from './types';\n\n/**\n * Every car in the game. To add one, add an entry: dealers, AI grids, the used lot,\n * the showroom model, sounds and event eligibility all follow from this data.\n * Units: hp, Nm, rpm, kg, metres. \`drag\` and \`downforce\` are CdA and ClA in m².\n */\nexport const CARS: CarSpec[] = [\n`;
let last = '';
for (const c of out) {
  if (c.maker !== last) { s += `\n  // ${c.maker[0].toUpperCase() + c.maker.slice(1)}\n`; last = c.maker; }
  const { id, name, maker, year, cls, price, power, torque, redline, weight, front, drive, frontShare, gears, final, drag, downforce, grip, engine, aspiration, body, colors } = c;
  s += `  {\n    id: '${id}', name: '${name}', maker: '${maker}', year: ${year}, cls: '${cls}', price: ${price},\n    power: ${power}, redline: ${redline}, engine: '${engine}', aspiration: '${aspiration}',\n    torque: ${js(torque)},\n    weight: ${weight}, front: ${front}, drive: '${drive}',${frontShare ? ` frontShare: ${frontShare},` : ''}\n    gears: ${js(gears)}, final: ${final},\n    drag: ${drag}, downforce: ${downforce}, grip: ${grip},\n    body: ${js(body)},\n    colors: ${js(colors)},\n  },\n`;
}
s += `];\nexport const carById = (id: string): CarSpec => {\n  const c = CARS.find((q) => q.id === id);\n  if (!c) throw new Error(\`Unknown car \${id}\`);\n  return c;\n};\n`;
writeFileSync(new URL('../src/data/cars.ts', import.meta.url), s);
console.log(out.length, 'cars');
