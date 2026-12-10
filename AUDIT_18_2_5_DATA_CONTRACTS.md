# 📋 RAPPORT D'AUDIT 18.2.5 — Vérification des contrats de données

**Date :** 6 décembre 2026  
**Périmètre :** Cohérence entre Schéma DB (`schema.sql`) ↔ Types TypeScript (`frontend-react/src/types/`) ↔ Réponses API réelles (`app.py`)

---

## 📊 Résumé exécutif

| Entité | Schéma DB | Types TS | API Response | Statut |
|--------|-----------|----------|--------------|--------|
| **User** | ✅ | ❌ Manquant | ✅ | ⚠️ Type manquant |
| **Product** | ✅ | ✅ | ✅ | ✅ OK |
| **Category** | ✅ | ✅ | ✅ | ✅ OK |
| **Carousel** | ✅ | ✅ | ✅ | ✅ OK |
| **Review** | ✅ | ✅ | ✅ | ✅ OK |
| **Order (Client)** | ✅ | ✅ | ✅ | ✅ OK |
| **Order (Admin)** | ✅ | ✅ | ✅ | ✅ OK |
| **OrderItem** | ✅ | ⚠️ Partial | ✅ | ⚠️ Différences |
| **Page (CMS)** | ✅ | ✅ | ✅ | ✅ OK |
| **Visit/Stats** | ✅ | ✅ | ✅ | ✅ OK |
| **ShopSettings** | ✅ | ✅ | ✅ | ✅ OK |
| **Auth/Session** | ✅ | ✅ | ✅ | ✅ OK |

---

## 🔍 Analyse détaillée par entité

### 1. 👤 **User / Auth**

| Aspect | Schéma DB | Type TS | API Response | Écart |
|--------|-----------|---------|--------------|-------|
| Table | `users(id, email, password, role, name)` | ❌ **Aucun type `User` défini** | `/api/auth/me` : `{authenticated, id, name, email, role}` | Type manquant |
| Login | — | `AuthUser {id, name, role, email}` | `{success, id, role, name}` | OK |
| Register | — | `AuthUser` | `{success, id, name, role}` | OK |
| Admin Users | — | `AdminUser {id, name, email, role}` | `[{id, email, name, role}]` | OK |

**⚠️ Problème :** Pas de type `User` partagé pour l'utilisateur courant. `AuthUser` utilisé mais incomplet (pas de `password` évidemment, mais structure différente selon contexte).

---

### 2. 📦 **Product**

| Champ DB | Type TS `Product` | API `GET /api/products` | API `GET /api/products/<id>` | POST/PUT Input |
|----------|-------------------|-------------------------|------------------------------|----------------|
| `id` | `number` | ✅ | ✅ | — |
| `name` | `string` | ✅ | ✅ | `ProductMutationInput.name` |
| `price` | `number` | ✅ `DOUBLE PRECISION` | ✅ | `number` |
| `description` | `string \| null` | ✅ `TEXT` | ✅ | `string` |
| `category` | `string \| null` | ✅ `TEXT` | ✅ | `string` |
| `image` | `string \| null` | ✅ `TEXT` | ✅ | `string` |
| `stock` | `number \| null` | ✅ `INTEGER` | ✅ | `number` |
| `rating` | `number \| null` | ✅ `DOUBLE PRECISION` | ✅ | `number` |

**✅ Cohérence parfaite** — Tous les champs mappés correctement.

---

### 3. 🏷️ **Category**

| Champ DB | Type TS `Category` | API Response |
|----------|-------------------|--------------|
| `id` | `number` | ✅ |
| `name` | `string` | ✅ |
| `icon` | `string \| null` | ✅ |

**✅ Cohérence parfaite** — `GET /api/categories` retourne `SELECT *`.

---

### 4. 🎠 **Carousel**

| Champ DB | Type TS `CarouselSlide` | Type TS `AdminCarouselSlide` | API Response |
|----------|------------------------|------------------------------|--------------|
| `id` | `number` | `number \| null` | ✅ |
| `title` | `string` | `string` | ✅ |
| `text` | `string` | `string` | ✅ |
| `image` | `string` | `string` | ✅ |
| `position` | `number` | `number` | ✅ |

**✅ Cohérence** — `AdminCarouselSlide` permet `id: null` pour création (correct).

---

### 5. ⭐ **Review**

| Champ DB | Type TS `Review` | API Response `GET /api/reviews/<product_id>` |
|----------|-----------------|---------------------------------------------|
| `id` | `number` | ✅ |
| `product_id` | `number` | ✅ |
| `user_name` | `string` | ✅ |
| `rating` | `number` | ✅ |
| `comment` | `string` | ✅ |
| `date` | `string` | ✅ |

**✅ Cohérence** — `ReviewInput` utilisé pour POST (sans `id`, `date`).

---

### 6. 🛒 **Order (Client) — `GET /api/orders` (legacy)**

| Champ DB `orders` | Type TS `CustomerOrder` | API Response Réel |
|-------------------|------------------------|-------------------|
| `id` | `id: number` | ✅ `o.id` |
| `user_id` | `userId: number` | ✅ `o.user_id` |
| `phone` | `phone: string \| null` | ✅ `o.phone` |
| `total_price` | `total: number` | ✅ `o.total_price as total` |
| `status` | `status: string` | ✅ `o.status` |
| `created_at` | `date: string` | ✅ `o.created_at as date` |

| Champ DB `order_items` + `products` | Type TS `CustomerOrderItem` | API Response Réel |
|-----------------------------------|---------------------------|-------------------|
| `quantity` | `qty: number` | ✅ `oi.quantity as qty` |
| `price` | `price: number` | ✅ `oi.price` |
| `products.name` | `name: string` | ✅ `p.name` (LEFT JOIN) |
| `products.image` | `image: string \| null` | ✅ `p.image` (LEFT JOIN) |

**✅ Cohérence** — Mapping correct. Note: `qty` vs `quantity` géré côté front (`readCustomerOrderItem`).

---

### 7. 🛒 **Order (Admin) — `GET /admin/orders` & `GET /admin/orders/<id>`**

| Champ DB | Type TS `AdminOrder` | API Response Réel |
|----------|---------------------|-------------------|
| `orders.id` | `id: number` | ✅ |
| `orders.user_id` | `userId: number` | ✅ |
| `orders.phone` | `phone: string` | ✅ (via `order_dict['user'].phone`) |
| `orders.total_price` | `totalPrice: number` | ✅ |
| `orders.status` | `status: string` | ✅ |
| `orders.created_at` | `createdAt: string` | ✅ |
| `users.name` | `clientName: string` | ✅ (fallback `Client #${id}`) |
| `users.email` | `clientEmail: string` | ✅ (fallback `N/A`) |

| Champ DB `order_items` + `products` | Type TS `AdminOrderItem` | API Response Réel |
|-----------------------------------|-------------------------|-------------------|
| `quantity` | `quantity: number` | ✅ |
| `price` | `price: number` | ✅ |
| `product_name` (fallback) | `name: string` | ✅ `item_dict['name']` |
| `product_image` (fallback) | `imageUrl: string \| null` | ✅ `item_dict['image_url']` |
| `product_id` | `productId?: number` | ✅ `oi.product_id` |

**✅ Cohérence** — Fallback géré côté backend (nouveau code 18.2.2) : `product_name` / `product_image` depuis `order_items` si produit supprimé.

---

### 8. 📦 **OrderItem — Différences subtiles**

| Contexte | Champs retournés par API | Type TS correspondant |
|----------|-------------------------|----------------------|
| **Client** (`/api/orders`) | `qty, price, name, image` | `CustomerOrderItem {qty, price, name, image}` |
| **Admin List** (`/admin/orders`) | `quantity, price, product_id, product_name, product_image, product_name_db, product_image_db` → transformé en `name, image_url` | `AdminOrderItem {quantity, price, name, imageUrl, productId?}` |
| **Admin Detail** (`/admin/orders/<id>`) | Même que List | `AdminOrderItem` |
| **Facture PDF** | `quantity, price, product_name, product_name_db` | N/A (génération serveur) |

**⚠️ Points d'attention :**
- `qty` (client) vs `quantity` (admin) — géré par `readCustomerOrderItem` côté front
- `image` (client) vs `imageUrl` (admin) — noms différents mais même sémantique
- Admin inclut `productId` optionnel, Client non

---

### 9. 📄 **Page (CMS)**

| Champ DB `pages` | Type TS `CmsPageData` | API `GET /api/pages` | API `GET /api/pages/<slug>` | POST/PUT Input |
|------------------|----------------------|---------------------|----------------------------|----------------|
| `slug` (PK) | `slug: string` | ✅ | ✅ | `CmsPageCreate.slug` |
| `title` | `title: string` | ✅ | ✅ | `title` |
| `content` | `content: string` | ✅ | ✅ | `content` |

**✅ Cohérence** — Types `CmsPageUpdate` (sans slug), `CmsPageCreate` (avec slug), `CmsPageUpdateResponse` corrects.

---

### 10. 📊 **Visits / Stats**

#### Admin Stats (`GET /api/stats`)
| API Response | Type TS `AdminStats` |
|--------------|---------------------|
| `{revenue, orders, products, users}` | ✅ `{revenue, orders, products, users}` |

#### Visit Stats (`GET /api/visits/stats`)
| API Response | Type TS `VisitStats` |
|--------------|---------------------|
| `today, month, previous_month, month_change, catalog_visits_month, orders_month, conversion, days[], products[]` | ✅ Mapping correct (noms snake_case ↔ camelCase gérés) |
| `days: [{date, count}]` | `VisitDay {date, count}` |
| `products: [{target, views, name}]` | `ViewedProductStat {id, name, views}` |

**✅ Cohérence** — `visitEvents` snake_case converti camel_case côté front implicitement.

---

### 11. ⚙️ **ShopSettings**

| Champ DB `shop_settings` | Type TS `ShopSettings` | API `GET /api/settings` | API `PUT /api/settings` |
|-------------------------|----------------------|------------------------|------------------------|
| `shop_name` | `shop_name: string` | ✅ | ✅ |
| `contact_email` | `contact_email: string` | ✅ | ✅ |
| `phone` | `phone: string` | ✅ | ✅ |
| `address` | `address: string` | ✅ | ✅ |
| `currency` | `currency: ShopCurrency` | ✅ | ✅ (validation `USD|EUR|GBP`) |

**✅ Cohérence** — Constantes `SHOP_CURRENCIES` et `CURRENCY_LABELS` côté front alignées.

---

### 12. 🔐 **Auth / Session**

| Endpoint | Request Input | Response Success | Response Error | Type TS |
|----------|---------------|------------------|----------------|---------|
| `GET /api/auth/me` | — | `{authenticated: true, id, name, email, role}` | `{authenticated: false, error}` | `MeResponse` + `FetchUserResult` |
| `POST /api/login` | `{email, password}` | `{success, id, role, name}` | `{success: false, error}` | `AuthResponse` → `AuthUser` |
| `POST /api/register` | `{name, email, password}` | `{success, id, name, role}` | `{success: false, message}` | `AuthResponse` → `AuthUser` |
| `POST /api/logout` | — | `{success, message}` | — | — |
| `POST /api/account/password` | `{current_password, new_password}` | `{success}` | `{error}` | — |

**✅ Cohérence** — Nouveaux types `FetchUserResult` (18.2.4) distinguent erreurs réseau vs auth.

---

## 🎯 **Écarts identifiés & Recommandations**

| # | Entité | Problème | Sévérité | Recommandation |
|---|--------|----------|----------|----------------|
| 1 | **User** | Aucun type `User` partagé (seul `AuthUser` et `AdminUser`) | 🟡 Mineur | Créer `types/user.ts` avec `interface User { id, name, email, role }` utilisé par `AuthUser`, `AdminUser`, `currentUser` |
| 2 | **OrderItem** | Noms de champs incohérents : `qty`/`quantity`, `image`/`imageUrl` | 🟡 Mineur | Standardiser : utiliser `quantity` et `imageUrl` partout, adapter `readCustomerOrderItem` |
| 3 | **Order (Client)** | `phone` peut être `null` en DB mais `string` en TS (`phone: string`) | 🟢 Info | Mettre `phone?: string \| null` dans `CustomerOrder` |
| 4 | **Product** | `stock` et `rating` `null` en DB mais `number \| null` en TS — OK | ✅ OK | — |
| 5 | **Review** | `date` stocké en `TEXT` en DB, `string` en TS — OK | ✅ OK | — |
| 6 | **VisitStats** | `month_change` et `conversion` peuvent être `null` en API, `number \| null` en TS — OK | ✅ OK | — |
| 7 | **AdminOrder** | `phone` string non-nullable en TS mais peut être `"N/A"` | 🟢 Info | Documenter ou utiliser `string` (valeur par défaut) |
| 8 | **Carousel** | `AdminCarouselSlide.id: number \| null` pour création — pattern correct | ✅ OK | — |

---

## 📝 **Plan d'action suggéré**

### Priorité 1 (Recommandé)
1. **Créer `src/types/user.ts`** avec `interface User` de base
2. **Faire hériter `AuthUser` et `AdminUser` de `User`** (ou utiliser `User` directement)
3. **Unifier `OrderItem` champs** : `quantity` + `imageUrl` partout

### Priorité 2 (Optionnel)
4. **Ajouter `phone?: string \| null`** dans `CustomerOrder`
5. **Documenter les fallbacks** (`"N/A"`, `"Produit indisponible"`) dans les types via commentaires JSDoc

### Priorité 3 (Qualité)
6. **Générer types depuis schéma DB** (ex: `pg2ts`, `kysely-codegen`) pour éviter dérive future
7. **Ajouter tests de contrat** (ex: `zod` validation des réponses API)

---

## ✅ **Conclusion 18.2.5**

**Globalement cohérent** — Les contrats de données sont respectés entre DB, API et Frontend.  
Les écarts sont **mineurs** (noms de champs, type `User` manquant) et n'impactent pas le fonctionnement.

**Aucun blocage pour passage en phase 6 (Déploiement).**

---

*Rapport généré dans le cadre de l'audit Phase 5 — Projet Andy / Takemore*