-- Trade master list (global). Sub-trades point to their parent.
insert into trades (code, name, sort_order) values
 ('civil','Civil and masonry',10),('shuttering','Shuttering and formwork',20),('bar_bending','Bar bending and reinforcement',30),
 ('concreting','Concreting',40),('waterproofing','Waterproofing',50),('plastering','Plastering',60),
 ('flooring','Flooring and tiling',70),('painting','Painting',80),('plumbing','Plumbing',90),('electrical','Electrical',100),
 ('hvac_fire','HVAC and fire fighting',110),('facade','Facade and glazing',120),('carpentry','Carpentry and joinery',130),
 ('false_ceiling','False ceiling and gypsum',140),('finishing','Finishing and interiors',150),('helpers','General helpers',160),
 ('other','Other specialist trades',900)
on conflict (code) do nothing;
insert into trades (code, name, parent_id, sort_order)
select v.code, v.name, t.id, v.so from (values
 ('alu_formwork','Aluminium formwork','shuttering',21),('conventional_shuttering','Conventional shuttering','shuttering',22),
 ('block_work','Block work','civil',11),('brick_work','Brick work','civil',12),
 ('wall_tiling','Wall tiling','flooring',71),('granite_marble','Granite and marble','flooring',72)
) v(code,name,parent,so) join trades t on t.code = v.parent
on conflict (code) do nothing;
