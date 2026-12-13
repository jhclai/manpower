-- Trades used in the existing Jain Housing contractor sheet, mapped into the
-- platform's trade tree so imported contractors can be matched.
insert into trades (code, name, sort_order) values
 ('foundation','Foundation and earthwork',5),('scaffolding','Scaffolding',165),('mep','MEP (combined)',95),
 ('steel_structural','Structural steel and fabrication',125),('equipment','Equipment and cranes',170),
 ('services','Consultants and services',180)
on conflict (code) do nothing;

insert into trades (code, name, parent_id, sort_order)
select v.code, v.name, t.id, v.so from (values
 ('shoring','Shoring','foundation',6),('earth_movers','Earth movers','foundation',7),('excavation','Excavation','foundation',8),
 ('piling','Piling','foundation',9),('pile_chipping','Pile chipping','foundation',10),('dewatering','Dewatering','foundation',11),
 ('demolition','Demolition','foundation',12),('plinth','Plinth area works','foundation',13),
 ('barbender_shuttering','Bar bending and shuttering','shuttering',23),
 ('steel_fitter','Steel fitter','bar_bending',31),
 ('texture','Texture painting','painting',81),('wood_polish','Wood polish','painting',82),
 ('mason_team','Mason team','civil',13),('civil_contractor','Civil contractor','civil',14),('all_rounder','All rounder','civil',15),
 ('structural_rectification','Structural rectification','civil',16),
 ('paver_block','Paver block','flooring',73),
 ('gypsum','Gypsum','false_ceiling',141),
 ('roofing','Roofing','facade',121),('structural_glazing','Structural glazing','facade',122),
 ('interior_contractor','Interior contractor','finishing',151),
 ('tower_crane','Tower crane','equipment',171),('container_office','Container office','equipment',172),
 ('pmc','PMC','services',181),('pest_control','Pest control','services',182),('ro_water','RO water','services',183),
 ('interior_designer','Interior designer','services',184),('landscape','Landscape','services',185)
) v(code,name,parent,so) join trades t on t.code = v.parent
on conflict (code) do nothing;
