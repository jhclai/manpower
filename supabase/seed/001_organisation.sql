-- First tenant. Run once after the migrations. The fixed id is used by the contractor import (--org).
insert into organisations (id, name)
values ('6a1e0c3e-0d6b-4c5e-9f2a-1a0b7c0d0001', 'Jain Housing and Constructions')
on conflict (id) do nothing;
