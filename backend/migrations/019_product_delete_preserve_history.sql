-- LOT 19.3.1 / 19.3.3 — Préservation de l'historique lors de la suppression d'un produit.
-- Ne pas exécuter automatiquement. À appliquer manuellement sur les bases existantes
-- (après sauvegarde), hors de ce lot.
--
-- Objectifs :
-- 1. Remplir les snapshots manquants sur order_items avant détachement.
-- 2. Remplacer toute FK order_items.product_id → products.id par ON DELETE SET NULL.
-- 3. Remplacer toute FK reviews.product_id → products.id par ON DELETE SET NULL.
--
-- Les FK sont découvertes via les métadonnées PostgreSQL (pas uniquement par nom),
-- afin de couvrir les noms générés (ex. order_items_product_id_fkey) et personnalisés
-- (ex. fk_order_items_product).
--
-- Les nouvelles installations doivent utiliser backend/schema.sql (déjà aligné).

BEGIN;

-- Backfill des snapshots pour les lignes historiques encore liées au catalogue.
UPDATE order_items AS oi
SET
    product_name = COALESCE(NULLIF(oi.product_name, ''), p.name),
    product_image = COALESCE(NULLIF(oi.product_image, ''), p.image)
FROM products AS p
WHERE oi.product_id = p.id
  AND (
      oi.product_name IS NULL
      OR oi.product_name = ''
      OR oi.product_image IS NULL
      OR oi.product_image = ''
  );

-- Supprime toutes les FK order_items.product_id → products.id (quel que soit le nom
-- ou l'action ON DELETE), puis recrée une seule contrainte SET NULL.
DO $migration$
DECLARE
    constraint_rec RECORD;
BEGIN
    FOR constraint_rec IN
        SELECT c.conname AS conname
        FROM pg_constraint AS c
        JOIN pg_class AS child ON child.oid = c.conrelid
        JOIN pg_namespace AS child_ns ON child_ns.oid = child.relnamespace
        JOIN pg_class AS parent ON parent.oid = c.confrelid
        JOIN pg_namespace AS parent_ns ON parent_ns.oid = parent.relnamespace
        WHERE c.contype = 'f'
          AND child_ns.nspname = current_schema()
          AND parent_ns.nspname = current_schema()
          AND child.relname = 'order_items'
          AND parent.relname = 'products'
          AND (
              SELECT array_agg(a.attname ORDER BY u.ord)
              FROM unnest(c.conkey) WITH ORDINALITY AS u(attnum, ord)
              JOIN pg_attribute AS a
                ON a.attrelid = c.conrelid AND a.attnum = u.attnum
          ) = ARRAY['product_id']::name[]
          AND (
              SELECT array_agg(a.attname ORDER BY u.ord)
              FROM unnest(c.confkey) WITH ORDINALITY AS u(attnum, ord)
              JOIN pg_attribute AS a
                ON a.attrelid = c.confrelid AND a.attnum = u.attnum
          ) = ARRAY['id']::name[]
    LOOP
        EXECUTE format(
            'ALTER TABLE order_items DROP CONSTRAINT %I',
            constraint_rec.conname
        );
    END LOOP;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint AS c
        JOIN pg_class AS child ON child.oid = c.conrelid
        JOIN pg_namespace AS child_ns ON child_ns.oid = child.relnamespace
        WHERE c.contype = 'f'
          AND child_ns.nspname = current_schema()
          AND child.relname = 'order_items'
          AND c.conname = 'fk_order_items_product'
    ) THEN
        ALTER TABLE order_items
            ADD CONSTRAINT fk_order_items_product
                FOREIGN KEY (product_id)
                REFERENCES products(id)
                ON DELETE SET NULL;
    END IF;
END
$migration$;

-- Idem pour reviews.product_id → products.id.
DO $migration$
DECLARE
    constraint_rec RECORD;
BEGIN
    FOR constraint_rec IN
        SELECT c.conname AS conname
        FROM pg_constraint AS c
        JOIN pg_class AS child ON child.oid = c.conrelid
        JOIN pg_namespace AS child_ns ON child_ns.oid = child.relnamespace
        JOIN pg_class AS parent ON parent.oid = c.confrelid
        JOIN pg_namespace AS parent_ns ON parent_ns.oid = parent.relnamespace
        WHERE c.contype = 'f'
          AND child_ns.nspname = current_schema()
          AND parent_ns.nspname = current_schema()
          AND child.relname = 'reviews'
          AND parent.relname = 'products'
          AND (
              SELECT array_agg(a.attname ORDER BY u.ord)
              FROM unnest(c.conkey) WITH ORDINALITY AS u(attnum, ord)
              JOIN pg_attribute AS a
                ON a.attrelid = c.conrelid AND a.attnum = u.attnum
          ) = ARRAY['product_id']::name[]
          AND (
              SELECT array_agg(a.attname ORDER BY u.ord)
              FROM unnest(c.confkey) WITH ORDINALITY AS u(attnum, ord)
              JOIN pg_attribute AS a
                ON a.attrelid = c.confrelid AND a.attnum = u.attnum
          ) = ARRAY['id']::name[]
    LOOP
        EXECUTE format(
            'ALTER TABLE reviews DROP CONSTRAINT %I',
            constraint_rec.conname
        );
    END LOOP;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint AS c
        JOIN pg_class AS child ON child.oid = c.conrelid
        JOIN pg_namespace AS child_ns ON child_ns.oid = child.relnamespace
        WHERE c.contype = 'f'
          AND child_ns.nspname = current_schema()
          AND child.relname = 'reviews'
          AND c.conname = 'fk_reviews_product'
    ) THEN
        ALTER TABLE reviews
            ADD CONSTRAINT fk_reviews_product
                FOREIGN KEY (product_id)
                REFERENCES products(id)
                ON DELETE SET NULL;
    END IF;
END
$migration$;

COMMIT;
