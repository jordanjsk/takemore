from flask import Flask, jsonify, request, send_from_directory, send_file, session, redirect, url_for
from functools import wraps
from flask_cors import CORS
from flask_wtf.csrf import CSRFProtect, CSRFError, generate_csrf
from datetime import date, timedelta
import re
from flask_mail import Mail, Message
import psycopg2
from psycopg2.extras import RealDictCursor
from psycopg2 import IntegrityError
import hashlib
import bcrypt
import os
from werkzeug.utils import secure_filename
import time
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas
from reportlab.lib import colors
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer
from reportlab.lib.styles import getSampleStyleSheet
import pandas as pd
import io
import logging
from markupsafe import escape

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')

app = Flask(__name__, static_folder='../frontend', static_url_path='')

# --- GESTION DES ENVIRONNEMENTS (DEV vs PROD) ---
FLASK_ENV = os.getenv('FLASK_ENV', 'development')
IS_PRODUCTION = (FLASK_ENV == 'production') or (os.getenv('RENDER') == 'true')

# Clé secrète : obligatoire en production (variable d'environnement uniquement).
_secret_key = (os.getenv('SECRET_KEY') or '').strip()
if IS_PRODUCTION:
    if not _secret_key:
        raise RuntimeError(
            'SECRET_KEY est obligatoire en production. '
            'Définissez la variable d\'environnement SECRET_KEY avant de démarrer.'
        )
    app.secret_key = _secret_key
else:
    # Développement local uniquement — jamais utilisée en production.
    app.secret_key = _secret_key or 'dev-only-insecure-secret-key'
app.config['PERMANENT_SESSION_LIFETIME'] = timedelta(hours=2)
app.config['WTF_CSRF_TIME_LIMIT'] = 7200  # Aligné sur PERMANENT_SESSION_LIFETIME (2h)

if IS_PRODUCTION:
    # Configuration de PRODUCTION
    # Liste des domaines de production autorisés (séparés par des virgules dans le .env)
    raw_origins = os.getenv(
        'ALLOWED_ORIGINS',
        'https://takemore.netlify.app,https://takemore.com,https://www.takemore.com'
    )
    ALLOWED_ORIGINS = [origin.strip() for origin in raw_origins.split(',') if origin.strip()]
    # En production (SameSite=None nécessite obligatoirement HTTPS donc Secure=True)
    app.config['SESSION_COOKIE_SAMESITE'] = 'None'
    app.config['SESSION_COOKIE_SECURE'] = True
else:
    # Configuration de DÉVELOPPEMENT (Local)
    # Autorise Live Server (5500), React/Vue (3000), Flask (5000)
    ALLOWED_ORIGINS = [
        'http://127.0.0.1:5000', 
        'http://localhost:5000', 
        'http://localhost:3000', 
        'http://127.0.0.1:5500',
        'http://127.0.0.1:5501',
        'http://localhost:5500'
    ]
    # En local sans HTTPS, on utilise Lax et Secure=False pour éviter que le navigateur bloque le cookie
    app.config['SESSION_COOKIE_SAMESITE'] = 'Lax'
    app.config['SESSION_COOKIE_SECURE'] = False

# Cookie de session inaccessible au JavaScript (défaut Flask, rendu explicite).
app.config['SESSION_COOKIE_HTTPONLY'] = True

# Indispensable pour Flask-WTF quand le frontend et le backend ne sont pas sur le même port (ex: Live Server)
app.config['WTF_CSRF_TRUSTED_ORIGINS'] = ALLOWED_ORIGINS

# --- CONFIGURATION CORS STRICTE (WHITELIST) ---
# On applique les règles CORS uniquement sur les endpoints qui en ont besoin
CORS(app, resources={
    r"/api/*": {"origins": ALLOWED_ORIGINS},
    r"/admin/*": {"origins": ALLOWED_ORIGINS}
}, supports_credentials=True)

# Protection CSRF
csrf = CSRFProtect(app)

@app.errorhandler(CSRFError)
def handle_csrf_error(e):
    return jsonify({'error': 'Token CSRF invalide ou expiré', 'code': 'CSRF_ERROR'}), 400

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

# Configuration PostgreSQL
POSTGRES_CONFIG = {
    'host': os.getenv('DB_HOST', 'localhost'),
    'port': int(os.getenv('DB_PORT', '5432')),
    'dbname': os.getenv('DB_NAME', 'andy'),
    'user': os.getenv('DB_USER', 'andy_user'),
    'password': os.getenv('DB_PASSWORD', 'andy_password')
}

# Dossier des uploads : variable d'environnement ou défaut local.
# Sur Render Disk, définir par ex. UPLOAD_FOLDER=/var/data/uploads
_upload_folder_env = (os.getenv('UPLOAD_FOLDER') or '').strip()
if _upload_folder_env:
    UPLOAD_FOLDER = os.path.abspath(_upload_folder_env)
else:
    UPLOAD_FOLDER = os.path.join(BASE_DIR, 'static', 'uploads')
ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg', 'gif', 'webp'}

app.config['UPLOAD_FOLDER'] = UPLOAD_FOLDER
app.config['MAX_CONTENT_LENGTH'] = 16 * 1024 * 1024

# Mail configuration (Replace with real credentials for production)
app.config['MAIL_SERVER'] = 'smtp.gmail.com'
app.config['MAIL_PORT'] = 587
app.config['MAIL_USE_TLS'] = True
app.config['MAIL_USERNAME'] = os.getenv('MAIL_USERNAME', 'contact@votresite.com')
app.config['MAIL_PASSWORD'] = os.getenv('MAIL_PASSWORD', 'votre-mot-de-passe')
app.config['MAIL_DEFAULT_SENDER'] = os.getenv('MAIL_DEFAULT_SENDER', 'contact@votresite.com')
mail = Mail(app)

if not os.path.exists(UPLOAD_FOLDER):
    os.makedirs(UPLOAD_FOLDER)

def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

def detect_image_format(header):
    """Identifie un format image autorisé à partir des octets magiques (sans dépendance externe)."""
    if not header or len(header) < 12:
        return None
    if header.startswith(b'\x89PNG\r\n\x1a\n'):
        return 'png'
    if header.startswith(b'\xff\xd8\xff'):
        return 'jpeg'
    if header.startswith(b'GIF87a') or header.startswith(b'GIF89a'):
        return 'gif'
    if header.startswith(b'RIFF') and header[8:12] == b'WEBP':
        return 'webp'
    return None

def is_valid_image_content(file_storage):
    """Vérifie que le contenu réel correspond à une image autorisée et à l'extension."""
    if not file_storage or not file_storage.filename:
        return False
    if not allowed_file(file_storage.filename):
        return False
    stream = file_storage.stream
    try:
        position = stream.tell()
    except Exception:
        position = 0
    try:
        header = stream.read(32)
        stream.seek(position)
    except Exception:
        try:
            stream.seek(position)
        except Exception:
            pass
        return False
    detected = detect_image_format(header)
    if not detected:
        return False
    ext = file_storage.filename.rsplit('.', 1)[1].lower()
    if detected == 'jpeg':
        return ext in ('jpg', 'jpeg')
    return ext == detected

def _upload_root_realpath():
    return os.path.realpath(app.config['UPLOAD_FOLDER'])

def local_upload_basename(image_value):
    """
    Retourne le nom de fichier local dans UPLOAD_FOLDER, ou None si externe / invalide.
    Ne traite jamais les URLs externes ni les chemins hors du dossier d'uploads.
    """
    if not image_value or not isinstance(image_value, str):
        return None
    value = image_value.strip()
    if not value:
        return None
    lower = value.lower()
    if lower.startswith(('http://', 'https://', 'data:', '//')):
        return None
    normalized = value.replace('\\', '/').lstrip('/')
    marker = 'static/uploads/'
    if marker in normalized:
        normalized = normalized.split(marker, 1)[-1]
    basename = os.path.basename(normalized)
    if not basename or basename != normalized.split('/')[-1]:
        return None
    if basename in ('.', '..') or '/' in basename or '\\' in basename:
        return None
    upload_root = _upload_root_realpath()
    candidate = os.path.realpath(os.path.join(upload_root, basename))
    if candidate != upload_root and not candidate.startswith(upload_root + os.sep):
        return None
    return basename

def count_image_references(conn, basename):
    """Compte les références à un fichier local (nom seul ou chemin /static/uploads/...)."""
    variants = (
        basename,
        f'static/uploads/{basename}',
        f'/static/uploads/{basename}',
    )
    row = conn.execute(
        '''
        SELECT (
            (SELECT COUNT(*) FROM products WHERE image IN %s)
            + (SELECT COUNT(*) FROM carousel WHERE image IN %s)
        ) AS total
        ''',
        (variants, variants),
    ).fetchone()
    return int(row['total'] or 0) if row else 0

def maybe_delete_unused_upload(conn, image_value):
    """
    Supprime un fichier uploadé uniquement s'il est local, présent dans UPLOAD_FOLDER,
    et plus référencé ni par un produit ni par le carousel.
    """
    basename = local_upload_basename(image_value)
    if not basename:
        return
    if count_image_references(conn, basename) > 0:
        return
    path = os.path.join(_upload_root_realpath(), basename)
    try:
        if os.path.isfile(path):
            os.remove(path)
            logging.info('Image orpheline supprimée: %s', basename)
    except OSError as exc:
        logging.warning('Impossible de supprimer l\'image %s: %s', basename, exc)

class PostgreSQLConnection:
    def __init__(self):
        self.conn = None
        db_url = os.getenv('DATABASE_URL') or os.getenv('INTERNAL_DATABASE_URL')
        source = 'DATABASE_URL' if db_url else 'DB_HOST/DB_*'
        try:
            if db_url:
                self.conn = psycopg2.connect(
                    db_url,
                    cursor_factory=RealDictCursor
                )
            else:
                self.conn = psycopg2.connect(
                    **POSTGRES_CONFIG,
                    cursor_factory=RealDictCursor
                )
        except psycopg2.Error as exc:
            if self.conn is not None:
                try:
                    self.conn.close()
                except Exception:
                    pass
                self.conn = None
            # Ne jamais journaliser l'URL, le mot de passe ou la chaîne de connexion.
            logging.error(
                'Connexion PostgreSQL impossible (source=%s, erreur=%s, code=%s). '
                'Vérifiez la disponibilité de la base et les variables d\'environnement.',
                source,
                type(exc).__name__,
                getattr(exc, 'pgcode', None) or 'n/a',
            )
            raise

    def execute(self, query, params=None):
        cursor = self.conn.cursor()
        cursor.execute(query, params or ())
        return cursor

    def cursor(self):
        return self.conn.cursor()

    def commit(self):
        self.conn.commit()

    def rollback(self):
        self.conn.rollback()

    def close(self):
        self.conn.close()


def get_db():
    return PostgreSQLConnection()
   

def init_db():
    """
    PostgreSQL est initialisé avec schema.sql.
    Les données existantes ont été migrées depuis SQLite.
    Flask ne recrée donc aucune table au démarrage.
    """
    logging.info("Base PostgreSQL utilisée. Initialisation ignorée.")

@app.route('/')
def index():
    return send_from_directory('../frontend', 'index.html')

@app.route('/<path:path>')
def serve_static(path):
    return send_from_directory('../frontend', path)

@app.route('/static/uploads/<path:filename>')
def serve_uploads(filename):
    return send_from_directory(app.config['UPLOAD_FOLDER'], filename)

def validate_email(email):
    import re
    pattern = r'^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$'
    return re.match(pattern, email) is not None

# --- GESTION SÉCURISÉE DES MOTS DE PASSE (BCRYPT) ---
def is_sha256_hash(hashed_password):
    """Détecte si un hash est au format SHA-256 (64 caractères hex)"""
    return len(hashed_password) == 64 and not hashed_password.startswith('$')

def hash_password(password):
    """Hashe un mot de passe avec bcrypt (salt automatique inclus)"""
    # bcrypt.gensalt() utilise un cost factor de 12 par défaut (recommandé)
    return bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')

def verify_password(plain_password, hashed_password):
    """Vérifie un mot de passe avec fallback pour les anciens hashs SHA-256"""
    if is_sha256_hash(hashed_password):
        # Fallback : l'utilisateur utilise encore un vieux mot de passe
        old_hash = hashlib.sha256(plain_password.encode('utf-8')).hexdigest()
        return old_hash == hashed_password
    else:
        # Vérification standard avec bcrypt
        try:
            return bcrypt.checkpw(plain_password.encode('utf-8'), hashed_password.encode('utf-8'))
        except ValueError:
            return False

def _wants_json_auth_response():
    return (
        request.is_json
        or request.path.startswith('/api/')
        or request.path.startswith('/admin/')
        or request.headers.get('X-Requested-With') == 'XMLHttpRequest'
        or 'application/json' in request.headers.get('Accept', '')
    )

# --- DÉCORATEUR POUR PROTÉGER LES ROUTES ADMIN ---
def admin_required(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        # 1. Vérifier si l'utilisateur est connecté
        user_id = session.get('user_id')
        if not user_id:
            if _wants_json_auth_response():
                return jsonify({'error': 'Non authentifié. Veuillez vous connecter.'}), 401
            return redirect('/')

        # 2. Revalider en base : compte toujours existant et rôle admin actuel
        # (évite qu'une ancienne session conserve des droits après révocation)
        conn = get_db()
        try:
            user = conn.execute(
                'SELECT id, role FROM users WHERE id = %s',
                (user_id,),
            ).fetchone()
        finally:
            conn.close()

        if not user:
            session.clear()
            if _wants_json_auth_response():
                return jsonify({'error': 'Non authentifié. Veuillez vous connecter.'}), 401
            return redirect('/')

        current_role = user['role']
        session['role'] = current_role
        if current_role != 'admin':
            logging.warning(
                'Tentative accès admin refusée: path=%s user_id=%s',
                request.path,
                user_id,
            )
            if _wants_json_auth_response():
                return jsonify({'error': 'Accès refusé. Droits administrateur requis.'}), 403
            return redirect('/')

        return f(*args, **kwargs)
    return decorated_function

@app.route('/api/csrf-token', methods=['GET'])
def get_csrf_token():
    return jsonify({'csrf_token': generate_csrf()})

@app.route('/api/auth/me', methods=['GET'])
def get_current_user():
    user_id = session.get('user_id')
    if not user_id:
        return jsonify({'authenticated': False, 'error': 'Non authentifié'}), 401

    conn = get_db()
    try:
        user = conn.execute(
            'SELECT id, name, email, role FROM users WHERE id = %s',
            (user_id,),
        ).fetchone()
    finally:
        conn.close()

    if not user:
        session.clear()
        return jsonify({'authenticated': False, 'error': 'Session invalide'}), 401

    if session.get('role') != user['role']:
        session['role'] = user['role']

    return jsonify({
        'authenticated': True,
        'id': user['id'],
        'name': user['name'],
        'email': user['email'],
        'role': user['role'],
    })

@app.route('/api/login', methods=['POST'])
def login():
    data = request.json
    email = data.get('email', '').strip()
    password = data.get('password', '')
    
    if not email or not password:
        return jsonify({'error': 'Email et mot de passe requis'}), 400
    if not validate_email(email):
        return jsonify({'error': 'Email invalide'}), 400
    
    conn = get_db()
    # On cherche l'utilisateur uniquement par son email
    user = conn.execute('SELECT * FROM users WHERE email = %s', (email,)).fetchone()
    
    if user and verify_password(password, user['password']):
        # --- MIGRATION PROGRESSIVE ---
        # Si le hash en BDD est un SHA-256, on le met à jour silencieusement vers bcrypt
        if is_sha256_hash(user['password']):
            new_hash = hash_password(password)
            conn.execute('UPDATE users SET password = %s WHERE id = %s', (new_hash, user['id']))
            conn.commit()
            print(f"[{email}] Mot de passe migré de SHA-256 vers Bcrypt.")
            
        # Enregistrer les infos dans la session Flask
        session.permanent = True
        session['user_id'] = user['id']
        session['role'] = user['role']
        
        conn.close()
        return jsonify({'success': True, 'id': user['id'], 'role': user['role'], 'name': user['name']})
        
    conn.close()
    return jsonify({'success': False, 'error': 'Identifiants incorrects'}), 401

@app.route('/api/logout', methods=['POST'])
def logout():
    session.clear()
    return jsonify({'success': True, 'message': 'Déconnecté avec succès'})

@app.route('/api/register', methods=['POST'])
def register():
    data = request.get_json(silent=True) or {}
    email = data.get('email', '').strip()
    password = data.get('password', '')
    name = escape(data.get('name', '').strip())
    
    if not email or not password or not name:
        return jsonify({'error': 'Tous les champs sont requis'}), 400
    if not validate_email(email):
        return jsonify({'error': 'Email invalide'}), 400
    if len(password) < 6:
        return jsonify({'error': 'Le mot de passe doit contenir au moins 6 caractères'}), 400
    
    # Hasher avec bcrypt au lieu de SHA-256
    password_hash = hash_password(password)
    
    conn = get_db()
    user_id = None
    try:
        c = conn.cursor()
        c.execute(
            'INSERT INTO users (email, password, role, name) VALUES (%s, %s, %s, %s) RETURNING id', (email, password_hash, 'user', name)
        )
        user_id = c.fetchone()['id']
        conn.commit()
        session.permanent = True
        session['user_id'] = user_id
        session['role'] = 'user'
        return jsonify({'success': True, 'id': user_id, 'name': name, 'role': 'user'}), 201
    except IntegrityError:
        return jsonify({'success': False, 'message': 'Email déjà utilisé'}), 400
    finally:
        conn.close()

@app.route('/api/products', methods=['GET'])
def get_products():
    conn = get_db()
    products = conn.execute('SELECT * FROM products').fetchall()
    conn.close()
    return jsonify([dict(p) for p in products])

@app.route('/api/products/<int:id>', methods=['GET'])
def get_product(id):
    conn = get_db()
    product = conn.execute('SELECT * FROM products WHERE id = %s', (id,)).fetchone()
    conn.close()
    return jsonify(dict(product)) if product else ('', 404)

@app.route('/api/products', methods=['POST'])
@admin_required
def create_product():
    data = request.json
    name = escape(data.get('name', '').strip())
    price = data.get('price')
    stock = data.get('stock')
    
    if not name: return jsonify({'error': 'Le nom du produit est requis'}), 400
    
    try:
        price = float(price) if price else 0
        stock = int(stock) if stock else 0
    except (ValueError, TypeError):
        return jsonify({'error': 'Prix et stock doivent être des nombres'}), 400
    
    if price < 0 or stock < 0: return jsonify({'error': 'Prix et stock doivent être positifs'}), 400
    
    description = escape(data.get('description', '').strip())
    category = escape(data.get('category', '').strip())
    image = escape(data.get('image', '').strip())
    
    conn = get_db()
    c = conn.cursor()
    c.execute('INSERT INTO products (name, price, description, category, image, stock, rating) VALUES (%s, %s, %s, %s, %s, %s, %s) RETURNING id',
              (name, price, description, category, image, stock, data.get('rating', 0)))
    product_id = c.fetchone()['id']
    conn.commit()
    conn.close()
    return jsonify({'id': product_id, 'success': True}), 201

@app.route('/api/products/<int:id>', methods=['PUT', 'DELETE'])
@admin_required
def update_or_delete_product(id):
    conn = get_db()
    if request.method == 'DELETE':
        previous = conn.execute(
            'SELECT image FROM products WHERE id = %s', (id,)
        ).fetchone()
        if previous:
            # Backfill snapshots avant détachement : l'historique conserve nom/image.
            conn.execute(
                '''
                UPDATE order_items AS oi
                SET
                    product_name = COALESCE(NULLIF(oi.product_name, ''), p.name),
                    product_image = COALESCE(NULLIF(oi.product_image, ''), p.image)
                FROM products AS p
                WHERE oi.product_id = p.id AND oi.product_id = %s
                ''',
                (id,),
            )
            # Détacher les lignes avant DELETE pour rester compatible même si
            # la FK legacy est encore en ON DELETE CASCADE.
            conn.execute(
                'UPDATE order_items SET product_id = NULL WHERE product_id = %s',
                (id,),
            )
            # Préserver les avis (product_id nullable) et éviter IntegrityError.
            conn.execute(
                'UPDATE reviews SET product_id = NULL WHERE product_id = %s',
                (id,),
            )
            conn.execute('DELETE FROM products WHERE id = %s', (id,))
            conn.commit()
            maybe_delete_unused_upload(conn, previous.get('image'))
        conn.close()
        return jsonify({'success': True})
    elif request.method == 'PUT':
        data = request.json
        name = escape(data.get('name', '').strip())
        price = data.get('price')
        stock = data.get('stock')
        if not name: return jsonify({'error': 'Le nom du produit est requis'}), 400
        try:
            price = float(price) if price else 0
            stock = int(stock) if stock else 0
        except: return jsonify({'error': 'Prix et stock doivent être des nombres'}), 400
        
        description = escape(data.get('description', '').strip())
        category = escape(data.get('category', '').strip())
        image = escape(data.get('image', '').strip())

        previous = conn.execute(
            'SELECT image FROM products WHERE id = %s', (id,)
        ).fetchone()
        previous_image = previous.get('image') if previous else None
        
        conn.execute('UPDATE products SET name=%s, price=%s, description=%s, category=%s, image=%s, stock=%s, rating=%s WHERE id=%s',
                     (name, price, description, category, image, stock, data.get('rating', 0), id))
        conn.commit()
        if previous_image and previous_image != image:
            maybe_delete_unused_upload(conn, previous_image)
        conn.close()
        return jsonify({'success': True})

@app.route('/api/categories', methods=['GET'])
def get_categories():
    conn = get_db()
    categories = conn.execute('SELECT * FROM categories').fetchall()
    conn.close()
    return jsonify([dict(c) for c in categories])

@app.route('/api/categories', methods=['POST'])
@admin_required
def create_category():
    data = request.json
    name = escape(data.get('name', '').strip())
    icon = escape(data.get('icon', '').strip())
    conn = get_db()
    conn.execute('INSERT INTO categories (name, icon) VALUES (%s, %s)', (name, icon))
    conn.commit()
    conn.close()
    return jsonify({'success': True}), 201

@app.route('/api/categories/<int:id>', methods=['DELETE'])
@admin_required
def delete_category(id):
    conn = get_db()
    conn.execute('DELETE FROM categories WHERE id = %s', (id,))
    conn.commit()
    conn.close()
    return jsonify({'success': True})

def parse_strict_positive_int(value):
    """Accepte uniquement un entier strictement positif (pas de bool, float, ni conversion silencieuse).

    Retourne (quantity, error_message). error_message est None si la valeur est valide.
    """
    if isinstance(value, bool):
        return None, 'Quantité invalide.'
    if isinstance(value, int):
        if value <= 0:
            return None, 'La quantité doit être supérieure à 0.'
        return value, None
    if isinstance(value, float):
        # Rejette 1.5 et 2.0 : aucune conversion silencieuse vers int.
        return None, 'Quantité invalide.'
    if isinstance(value, str):
        trimmed = value.strip()
        if not trimmed:
            return None, 'Quantité invalide.'
        # Forme historique acceptée : chaîne d'entier positif ("2"), sans décimale ni signe.
        if re.fullmatch(r'[1-9]\d*', trimmed):
            return int(trimmed), None
        if re.fullmatch(r'0+', trimmed) or re.fullmatch(r'-\d+', trimmed):
            return None, 'La quantité doit être supérieure à 0.'
        return None, 'Quantité invalide.'
    return None, 'Quantité invalide.'


# Legacy api endpoints mapping for backwards compatibility
@app.route('/api/orders', methods=['GET'])
def get_orders_legacy():
    user_id = session.get('user_id')
    if not user_id:
        return jsonify({'error': 'Non authentifié. Veuillez vous connecter.'}), 401

    conn = get_db()
    base_query = '''
        SELECT o.id, o.user_id, o.phone, o.total_price as total, o.status, o.created_at as date, u.name as user_name, u.email as user_email 
        FROM orders o 
        LEFT JOIN users u ON o.user_id = u.id 
    '''
    if session.get('role') == 'admin':
        orders = conn.execute(base_query + 'ORDER BY o.created_at DESC').fetchall()
    else:
        orders = conn.execute(
            base_query + 'WHERE o.user_id = %s ORDER BY o.created_at DESC',
            (user_id,)
        ).fetchall()
    
    orders_list = []
    for o in orders:
        order_dict = dict(o)
        items = conn.execute('''
            SELECT oi.quantity as qty, oi.price,
                   COALESCE(NULLIF(oi.product_name, ''), p.name, 'Produit indisponible') AS name,
                   COALESCE(NULLIF(oi.product_image, ''), p.image) AS image
            FROM order_items oi
            LEFT JOIN products p ON oi.product_id = p.id
            WHERE oi.order_id = %s
        ''', (o['id'],)).fetchall()
        order_dict['items'] = [dict(i) for i in items]
        orders_list.append(order_dict)
    conn.close()
    return jsonify(orders_list)

@app.route('/api/orders', methods=['POST'])
def create_order_legacy():
    user_id = session.get('user_id')
    if not user_id:
        return jsonify({'error': 'Non authentifié. Veuillez vous connecter.'}), 401

    if session.get('role') == 'admin':
        return jsonify({'error': 'L\'administrateur système ne peut pas passer de commande.'}), 403

    data = request.get_json(silent=True) or {}
    if 'items' not in data or not isinstance(data['items'], list) or len(data['items']) == 0:
        return jsonify({'error': 'La commande doit contenir au moins un produit.'}), 400

    requested_qty: dict[int, int] = {}
    for item in data['items']:
        if not isinstance(item, dict):
            return jsonify({'error': 'Quantité invalide.'}), 400

        raw_product_id = item.get('product_id', item.get('id'))
        try:
            product_id = int(raw_product_id)
        except (ValueError, TypeError):
            logging.warning("Commande rejetée: identifiant produit invalide")
            return jsonify({'error': 'Quantité invalide.'}), 400

        if 'quantity' in item:
            raw_quantity = item.get('quantity')
        elif 'qty' in item:
            raw_quantity = item.get('qty')
        else:
            logging.warning(
                f"Commande rejetée: quantité absente pour le produit {product_id}"
            )
            return jsonify({'error': 'Quantité invalide.'}), 400

        quantity, quantity_error = parse_strict_positive_int(raw_quantity)
        if quantity_error is not None:
            logging.warning(
                f"Commande rejetée: quantité invalide pour le produit {product_id} ({raw_quantity!r})"
            )
            return jsonify({'error': quantity_error}), 400

        requested_qty[product_id] = requested_qty.get(product_id, 0) + quantity

    phone = escape(data.get('phone', '').strip())
    status = 'En attente'
    conn = get_db()
    try:
        c = conn.cursor()
        total_calculated = 0.0
        valid_items = []

        # Ordre déterministe pour éviter les interblocages FOR UPDATE.
        for product_id in sorted(requested_qty.keys()):
            quantity = requested_qty[product_id]
            product = conn.execute(
                '''
                SELECT id, name, price, image, stock
                FROM products
                WHERE id = %s
                FOR UPDATE
                ''',
                (product_id,),
            ).fetchone()
            if not product:
                conn.rollback()
                logging.warning(
                    f"Commande rejetée: tentative d'achat d'un produit inexistant ({product_id})"
                )
                return jsonify({'error': f"Le produit {product_id} n'existe pas."}), 400

            stock = product['stock']
            available = None if stock is None else int(stock)
            if available is not None and quantity > available:
                conn.rollback()
                product_label = product['name'] or f'#{product_id}'
                logging.warning(
                    f"Commande rejetée: stock insuffisant produit {product_id} "
                    f"(demandé={quantity}, dispo={available})"
                )
                return jsonify({
                    'error': (
                        f"Stock insuffisant pour « {product_label} » "
                        f"(disponible : {available}, demandé : {quantity})."
                    )
                }), 400

            product_price = float(product['price'])
            total_calculated += product_price * quantity
            valid_items.append({
                'product_id': product_id,
                'quantity': quantity,
                'price': product_price,
                'product_name': product['name'] or '',
                'product_image': product['image'] or '',
                'available': available,
            })

        order_id = conn.execute(
            '''
            INSERT INTO orders (user_id, phone, total_price, status, created_at)
            VALUES (%s, %s, %s, %s, %s)
            RETURNING id
            ''',
            (user_id, phone, total_calculated, status, time.strftime("%Y-%m-%d")),
        ).fetchone()['id']

        for item in valid_items:
            c.execute(
                '''
                INSERT INTO order_items
                    (order_id, product_id, product_name, product_image, quantity, price)
                VALUES (%s, %s, %s, %s, %s, %s)
                ''',
                (
                    order_id,
                    item['product_id'],
                    item['product_name'],
                    item['product_image'],
                    item['quantity'],
                    item['price'],
                ),
            )
            if item['available'] is not None:
                c.execute(
                    '''
                    UPDATE products
                    SET stock = stock - %s
                    WHERE id = %s AND stock >= %s
                    ''',
                    (item['quantity'], item['product_id'], item['quantity']),
                )
                if c.rowcount != 1:
                    conn.rollback()
                    return jsonify({
                        'error': (
                            f"Stock insuffisant pour « {item['product_name'] or item['product_id']} »."
                        )
                    }), 400

        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

    logging.info(f"Commande #{order_id} sécurisée créée. Total vérifié: {total_calculated}$")
    return jsonify({'id': order_id, 'success': True, 'total_paye': total_calculated}), 201

@app.route('/api/orders/<int:id>', methods=['PUT', 'DELETE'])
@admin_required
def modify_order_legacy(id):
    conn = get_db()
    if request.method == 'DELETE':
        conn.execute('DELETE FROM orders WHERE id = %s', (id,))
    else:
        data = request.json
        if 'status' in data:
            conn.execute('UPDATE orders SET status = %s WHERE id = %s', (data['status'], id))
    conn.commit()
    conn.close()
    return jsonify({'success': True})

# --- NEW ADMIN ROUTES ---

@app.route('/admin/orders', methods=['GET'])
@admin_required
def admin_get_orders():
    conn = get_db()
    orders = conn.execute('''
        SELECT o.id, o.user_id, o.phone, o.total_price, o.status, o.created_at, u.name as user_name, u.email as user_email 
        FROM orders o 
        LEFT JOIN users u ON o.user_id = u.id 
        ORDER BY o.created_at DESC
    ''').fetchall()
    
    orders_list = []
    for o in orders:
        order_dict = dict(o)
        order_dict['user'] = {
            'name': o['user_name'] or f"{o['user_email'] if o['user_email'] else 'Client #' + str(order_dict['user_id'])}",
            'email': o['user_email'] or "N/A",
            'phone': o['phone'] or "N/A"
        }
        
        items = conn.execute('''
            SELECT oi.quantity, oi.price,
                   COALESCE(NULLIF(oi.product_name, ''), p.name, 'Produit indisponible') AS name,
                   COALESCE(NULLIF(oi.product_image, ''), p.image) AS image_url
            FROM order_items oi
            LEFT JOIN products p ON oi.product_id = p.id
            WHERE oi.order_id = %s
        ''', (o['id'],)).fetchall()
        order_dict['items'] = [dict(i) for i in items]
        orders_list.append(order_dict)
        
    conn.close()
    return jsonify(orders_list)

@app.route('/admin/orders/<int:id>', methods=['GET'])
@admin_required
def admin_get_order(id):
    conn = get_db()
    order = conn.execute('''
        SELECT o.id, o.user_id, o.phone, o.total_price, o.status, o.created_at, u.name as user_name, u.email as user_email 
        FROM orders o 
        LEFT JOIN users u ON o.user_id = u.id 
        WHERE o.id = %s
    ''', (id,)).fetchone()
    
    if not order:
        return jsonify({'error': 'Commande introuvable'}), 404
        
    order_dict = dict(order)
    order_dict['user'] = {
        'name': order['user_name'] or f"{order['user_email'] if order['user_email'] else 'Client #' + str(order_dict['user_id'])}",
        'email': order['user_email'] or "N/A",
        'phone': order['phone'] or "N/A"
    }
    
    items = conn.execute('''
        SELECT oi.product_id, oi.quantity, oi.price,
               COALESCE(NULLIF(oi.product_name, ''), p.name, 'Produit indisponible') AS name,
               COALESCE(NULLIF(oi.product_image, ''), p.image) AS image_url
        FROM order_items oi
        LEFT JOIN products p ON oi.product_id = p.id
        WHERE oi.order_id = %s
    ''', (id,)).fetchall()
    
    order_dict['items'] = [dict(i) for i in items]
    conn.close()
    return jsonify(order_dict)

@app.route('/admin/orders/<int:id>/status', methods=['PUT'])
@admin_required
def admin_update_order_status(id):
    data = request.json
    new_status = data.get('status')
    
    if not new_status:
        return jsonify({'error': 'Status requisition'}), 400
        
    conn = get_db()
    conn.execute('UPDATE orders SET status = %s WHERE id = %s', (new_status, id))
    conn.commit()
    
    if new_status.lower() in ['livrée', 'livree', 'livree']:
        order_info = conn.execute('''
            SELECT o.id, o.total_price, u.name, u.email 
            FROM orders o 
            JOIN users u ON o.user_id = u.id 
            WHERE o.id = %s
        ''', (id,)).fetchone()
        
        if order_info and order_info['email']:
            try:
                # Generate PDF
                pdf_buffer = generate_invoice_pdf(id, conn)
                pdf_buffer.seek(0)
                
                # Send Email
                msg = Message(
                    subject=f"Votre commande #{order_info['id']} est livrée",
                    recipients=[order_info['email']],
                    body=f"Bonjour {order_info['name']},\n\nMerci d'avoir commandé sur Takemore.\nVotre commande #{order_info['id']} a été livrée avec succès.\nMontant total : {order_info['total_price']} $.\n\nVeuillez trouver votre facture en pièce jointe.\n\nCordialement,\nL'équipe Takemore"
                )
                msg.attach(f"facture_{order_info['id']}.pdf", "application/pdf", pdf_buffer.read())
                mail.send(msg)
            except Exception as e:
                print(f"Failed to send email: {e}")
                
    conn.close()
    return jsonify({'success': True, 'status': new_status})

@app.route('/admin/orders/export/excel', methods=['GET'])
@admin_required
def admin_export_excel():
    conn = get_db()
    orders = conn.execute('''
        SELECT o.id, u.name as client, u.email, (SELECT COUNT(*) FROM order_items WHERE order_id = o.id) as total_products, o.total_price, o.status, o.created_at
        FROM orders o
        LEFT JOIN users u ON o.user_id = u.id
        ORDER BY o.created_at DESC
    ''').fetchall()
    conn.close()

    data = [dict(o) for o in orders]
    df = pd.DataFrame(data)
    
    if not df.empty:
        df.columns = ['ID Commande', 'Client', 'Email', 'Nb Produits', 'Total ($)', 'Statut', 'Date']

    output = io.BytesIO()
    with pd.ExcelWriter(output, engine='openpyxl') as writer:
        df.to_excel(writer, index=False, sheet_name='Commandes')
    output.seek(0)
    
    return send_file(output, as_attachment=True, download_name="commandes_export.xlsx", mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")

def generate_invoice_pdf(order_id, conn):
    order = conn.execute('''
        SELECT o.id, o.total_price, o.created_at, u.name, u.email 
        FROM orders o 
        LEFT JOIN users u ON o.user_id = u.id 
        WHERE o.id = %s
    ''', (order_id,)).fetchone()
    
    items = conn.execute('''
        SELECT
            COALESCE(NULLIF(oi.product_name, ''), p.name, 'Produit indisponible') AS name,
            oi.quantity,
            oi.price,
            (oi.quantity * oi.price) AS total_line
        FROM order_items oi
        LEFT JOIN products p ON oi.product_id = p.id
        WHERE oi.order_id = %s
    ''', (order_id,)).fetchall()
    
    pdf_buffer = io.BytesIO()
    doc = SimpleDocTemplate(pdf_buffer, pagesize=letter)
    elements = []
    
    styles = getSampleStyleSheet()
    
    elements.append(Paragraph("<b><font size=18>Takemore - Facture</font></b>", styles['Title']))
    elements.append(Spacer(1, 20))
    
    elements.append(Paragraph(f"<b>Commande ID:</b> {order['id']}", styles['Normal']))
    elements.append(Paragraph(f"<b>Date:</b> {order['created_at']}", styles['Normal']))
    elements.append(Spacer(1, 10))
    
    elements.append(Paragraph(f"<b>Client:</b> {order['name'] or 'N/A'}", styles['Normal']))
    elements.append(Paragraph(f"<b>Email:</b> {order['email'] or 'N/A'}", styles['Normal']))
    elements.append(Spacer(1, 20))
    
    data = [["Produit", "Quantité", "Prix Unitaire ($)", "Total ($)"]]
    for item in items:
        data.append([item["name"], str(item["quantity"]), f"{item['price']:.2f}", f"{item['total_line']:.2f}"])
        
    t = Table(data, style=[
        ('BACKGROUND', (0,0), (-1,0), colors.grey),
        ('TEXTCOLOR', (0,0), (-1,0), colors.whitesmoke),
        ('ALIGN', (0,0), (-1,-1), 'CENTER'),
        ('FONTNAME', (0,0), (-1,0), 'Helvetica-Bold'),
        ('BOTTOMPADDING', (0,0), (-1,0), 12),
        ('BACKGROUND', (0,1), (-1,-1), colors.beige),
        ('GRID', (0,0), (-1,-1), 1, colors.black)
    ])
    
    elements.append(t)
    elements.append(Spacer(1, 20))
    elements.append(Paragraph(f"<b>Montant Total:</b> {order['total_price']:.2f} $", styles['Heading3']))
    
    doc.build(elements)
    
    return pdf_buffer

@app.route('/admin/orders/<int:id>/invoice', methods=['GET'])
@admin_required
def admin_generate_invoice_route(id):
    conn = get_db()
    pdf_buffer = generate_invoice_pdf(id, conn)
    conn.close()
    pdf_buffer.seek(0)
    
    return send_file(pdf_buffer, as_attachment=True, download_name=f"facture_{id}.pdf", mimetype="application/pdf")

# Other API endpoints (Carousel, Stats, Uploads, Users) remain the same
@app.route('/api/carousel', methods=['GET'])
def get_carousel():
    conn = get_db()
    slides = conn.execute('SELECT * FROM carousel ORDER BY position').fetchall()
    conn.close()
    return jsonify([dict(s) for s in slides])

@app.route('/api/carousel', methods=['POST'])
@admin_required
def create_carousel():
    data = request.json
    title = escape(data.get('title', '').strip())
    text = escape(data.get('text', '').strip())
    image = escape(data.get('image', '').strip())
    position = data.get('position', 0)
    conn = get_db()
    conn.execute('INSERT INTO carousel (title, text, image, position) VALUES (%s, %s, %s, %s)',
              (title, text, image, position))
    conn.commit()
    conn.close()
    return jsonify({'success': True}), 201

@app.route('/api/carousel/<int:id>', methods=['DELETE'])
@admin_required
def delete_carousel(id):
    conn = get_db()
    previous = conn.execute(
        'SELECT image FROM carousel WHERE id = %s', (id,)
    ).fetchone()
    conn.execute('DELETE FROM carousel WHERE id = %s', (id,))
    conn.commit()
    if previous:
        maybe_delete_unused_upload(conn, previous.get('image'))
    conn.close()
    return jsonify({'success': True})

@app.route('/api/reviews/<int:product_id>', methods=['GET'])
def get_reviews(product_id):
    conn = get_db()
    reviews = conn.execute('SELECT * FROM reviews WHERE product_id = %s ORDER BY date DESC', (product_id,)).fetchall()
    conn.close()
    return jsonify([dict(r) for r in reviews])

@app.route('/api/reviews', methods=['POST'])
def create_review():
    data = request.get_json(silent=True) or {}
    try:
        product_id = int(data.get('product_id'))
        rating = int(data.get('rating'))
    except (TypeError, ValueError):
        return jsonify({'error': 'Produit et note invalides'}), 400

    comment = re.sub(r'<[^>]*>', '', str(data.get('comment', ''))).strip()
    if rating < 1 or rating > 5 or not comment:
        return jsonify({'error': 'Note entre 1 et 5 et commentaire requis'}), 400
    if len(comment) > 2000:
        return jsonify({'error': 'Le commentaire dépasse 2000 caractères'}), 400

    conn = get_db()
    try:
        product = conn.execute('SELECT id FROM products WHERE id = %s', (product_id,)).fetchone()
        if not product:
            return jsonify({'error': 'Produit introuvable'}), 404

        user_name = 'Anonyme'
        if session.get('user_id'):
            user = conn.execute('SELECT name FROM users WHERE id = %s', (session['user_id'],)).fetchone()
            if user and user['name']:
                user_name = str(user['name']).strip() or 'Client'
        else:
            supplied = re.sub(r'<[^>]*>', '', str(data.get('user_name', ''))).strip()
            user_name = supplied or 'Anonyme'
        user_name = user_name[:80]

        cursor = conn.cursor()
        cursor.execute(
            'INSERT INTO reviews (product_id, user_name, rating, comment, date) VALUES (%s, %s, %s, %s, %s) RETURNING id',
            (product_id, user_name, rating, comment, date.today().isoformat()),
        )
        review_id = cursor.fetchone()['id']
        conn.commit()
        return jsonify({'success': True, 'id': review_id}), 201
    finally:
        conn.close()

@app.route('/api/pages', methods=['GET'])
def get_pages():
    conn = get_db()
    pages = conn.execute('SELECT * FROM pages').fetchall()
    conn.close()
    return jsonify([dict(p) for p in pages])

@app.route('/api/pages/<slug>', methods=['GET'])
def get_page(slug):
    conn = get_db()
    page = conn.execute('SELECT * FROM pages WHERE slug = %s', (slug,)).fetchone()
    conn.close()
    if page:
        return jsonify(dict(page))
    return jsonify({'error': 'Page not found'}), 404

PAGE_SLUG_PATTERN = re.compile(r'^[a-z0-9]+(?:-[a-z0-9]+)*$')

def read_page_fields(data):
    if not isinstance(data, dict):
        return None, 'Données invalides.'
    title = str(data.get('title', '')).strip()
    content = data.get('content', '')
    if not isinstance(content, str):
        return None, 'Le contenu doit être du texte.'
    if not title:
        return None, 'Le titre est requis.'
    if len(title) > 200:
        return None, 'Le titre est trop long.'
    if len(content) > 100000:
        return None, 'Le contenu est trop long.'
    return {'title': title, 'content': content}, None

@app.route('/api/pages', methods=['POST'])
@admin_required
def create_page():
    fields, error = read_page_fields(request.json or {})
    if error:
        return jsonify({'error': error}), 400
    slug = str((request.json or {}).get('slug', '')).strip().lower()
    if not PAGE_SLUG_PATTERN.match(slug) or len(slug) > 80:
        return jsonify({'error': 'Le slug doit contenir des lettres, des chiffres et des tirets.'}), 400

    conn = get_db()
    try:
        conn.execute(
            'INSERT INTO pages (slug, title, content) VALUES (%s, %s, %s)',
            (slug, fields['title'], fields['content']),
        )
        conn.commit()
    except IntegrityError:
        conn.rollback()
        return jsonify({'error': 'Une page avec ce slug existe déjà.'}), 409
    finally:
        conn.close()
    return jsonify({'success': True, 'slug': slug}), 201

@app.route('/api/pages/<slug>', methods=['PUT'])
@admin_required
def update_page(slug):
    fields, error = read_page_fields(request.json or {})
    if error:
        return jsonify({'error': error}), 400

    conn = get_db()
    try:
        cursor = conn.cursor()
        cursor.execute(
            'UPDATE pages SET title = %s, content = %s WHERE slug = %s',
            (fields['title'], fields['content'], slug),
        )
        if cursor.rowcount == 0:
            conn.rollback()
            return jsonify({'error': 'Page not found'}), 404
        conn.commit()
    finally:
        conn.close()
    return jsonify({'success': True})

@app.route('/api/pages/<slug>', methods=['DELETE'])
@admin_required
def delete_page(slug):
    conn = get_db()
    try:
        cursor = conn.cursor()
        cursor.execute('DELETE FROM pages WHERE slug = %s', (slug,))
        if cursor.rowcount == 0:
            conn.rollback()
            return jsonify({'error': 'Page not found'}), 404
        conn.commit()
    finally:
        conn.close()
    return jsonify({'success': True})

SHOP_CURRENCIES = ('USD', 'EUR', 'GBP', 'CDF')

def ensure_shop_settings_table(conn):
    conn.execute(
        '''
        CREATE TABLE IF NOT EXISTS shop_settings (
            id INTEGER PRIMARY KEY,
            shop_name TEXT NOT NULL,
            contact_email TEXT NOT NULL DEFAULT '',
            phone TEXT NOT NULL DEFAULT '',
            address TEXT NOT NULL DEFAULT '',
            currency TEXT NOT NULL DEFAULT 'USD'
        )
        '''
    )
    conn.commit()

def default_shop_settings():
    return {
        'shop_name': 'Takemore',
        'contact_email': '',
        'phone': '',
        'address': '',
        'currency': 'USD',
    }

def read_shop_settings(conn):
    ensure_shop_settings_table(conn)
    row = conn.execute('SELECT * FROM shop_settings WHERE id = 1').fetchone()
    if not row:
        return default_shop_settings()
    return {
        'shop_name': row['shop_name'] or 'Takemore',
        'contact_email': row['contact_email'] or '',
        'phone': row['phone'] or '',
        'address': row['address'] or '',
        'currency': row['currency'] if row['currency'] in SHOP_CURRENCIES else 'USD',
    }

def validate_shop_settings(data):
    if not isinstance(data, dict):
        return None, 'Données invalides.'
    shop_name = str(data.get('shop_name', '')).strip()
    contact_email = str(data.get('contact_email', '')).strip()
    phone = str(data.get('phone', '')).strip()
    address = str(data.get('address', '')).strip()
    currency = str(data.get('currency', '')).strip().upper()
    if not shop_name or len(shop_name) > 80:
        return None, 'Le nom de la boutique est requis (80 caractères maximum).'
    if contact_email and (not validate_email(contact_email) or len(contact_email) > 120):
        return None, 'L’adresse e-mail de contact est invalide.'
    if len(phone) > 40 or (phone and not re.match(r'^[0-9+().\s-]{3,40}$', phone)):
        return None, 'Le téléphone est invalide.'
    if len(address) > 400:
        return None, 'L’adresse est trop longue.'
    if currency not in SHOP_CURRENCIES:
        return None, 'La devise doit être USD, EUR, GBP ou CDF.'
    return {
        'shop_name': shop_name,
        'contact_email': contact_email,
        'phone': phone,
        'address': address,
        'currency': currency,
    }, None

@app.route('/api/settings', methods=['GET'])
def get_shop_settings():
    conn = get_db()
    try:
        return jsonify(read_shop_settings(conn))
    finally:
        conn.close()

@app.route('/api/settings', methods=['PUT'])
@admin_required
def update_shop_settings():
    fields, error = validate_shop_settings(request.json or {})
    if error:
        return jsonify({'error': error}), 400
    conn = get_db()
    try:
        ensure_shop_settings_table(conn)
        conn.execute(
            '''
            INSERT INTO shop_settings (id, shop_name, contact_email, phone, address, currency)
            VALUES (1, %s, %s, %s, %s, %s)
            ON CONFLICT (id) DO UPDATE SET
                shop_name = EXCLUDED.shop_name,
                contact_email = EXCLUDED.contact_email,
                phone = EXCLUDED.phone,
                address = EXCLUDED.address,
                currency = EXCLUDED.currency
            ''',
            (
                fields['shop_name'],
                fields['contact_email'],
                fields['phone'],
                fields['address'],
                fields['currency'],
            ),
        )
        conn.commit()
    finally:
        conn.close()
    return jsonify({'success': True, **fields})

@app.route('/api/account/password', methods=['POST'])
@admin_required
def change_admin_password():
    data = request.json or {}
    current_password = data.get('current_password', '')
    new_password = data.get('new_password', '')
    if not isinstance(current_password, str) or not isinstance(new_password, str):
        return jsonify({'error': 'Données invalides.'}), 400
    if len(new_password) < 6:
        return jsonify({'error': 'Le nouveau mot de passe doit contenir au moins 6 caractères.'}), 400
    if new_password == current_password:
        return jsonify({'error': 'Le nouveau mot de passe doit être différent de l’actuel.'}), 400

    user_id = session.get('user_id')
    conn = get_db()
    try:
        user = conn.execute('SELECT password FROM users WHERE id = %s', (user_id,)).fetchone()
        if not user or not verify_password(current_password, user['password']):
            return jsonify({'error': 'Le mot de passe actuel est incorrect.'}), 400
        conn.execute(
            'UPDATE users SET password = %s WHERE id = %s',
            (hash_password(new_password), user_id),
        )
        conn.commit()
    finally:
        conn.close()
    return jsonify({'success': True})

VISIT_KINDS = ('catalog', 'product', 'page')

def ensure_visit_table(conn):
    conn.execute(
        '''
        CREATE TABLE IF NOT EXISTS visit_events (
            id INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
            visitor_hash TEXT NOT NULL,
            kind TEXT NOT NULL,
            target TEXT NOT NULL DEFAULT '',
            visited_on DATE NOT NULL DEFAULT CURRENT_DATE
        )
        '''
    )
    conn.execute(
        '''
        CREATE UNIQUE INDEX IF NOT EXISTS visit_events_once
        ON visit_events (visitor_hash, kind, target, visited_on)
        '''
    )
    conn.commit()

def month_start_sql(offset_months=0):
    if offset_months == 0:
        return "date_trunc('month', CURRENT_DATE)::date"
    return f"(date_trunc('month', CURRENT_DATE) - INTERVAL '{int(offset_months)} month')::date"

@app.route('/api/visits', methods=['POST'])
def record_visit():
    data = request.json or {}
    visitor = str(data.get('visitor', '')).strip().lower()
    kind = str(data.get('kind', '')).strip()
    target = str(data.get('target', '')).strip()
    if not re.fullmatch(r'[a-f0-9]{16,64}', visitor):
        return jsonify({'error': 'Visiteur invalide.'}), 400
    if kind not in VISIT_KINDS:
        return jsonify({'error': 'Type de visite invalide.'}), 400
    if kind == 'catalog':
        target = ''
    elif kind == 'product':
        if not re.fullmatch(r'\d{1,12}', target):
            return jsonify({'error': 'Produit invalide.'}), 400
    elif not PAGE_SLUG_PATTERN.match(target) or len(target) > 80:
        return jsonify({'error': 'Page invalide.'}), 400

    visitor_hash = hashlib.sha256(visitor.encode('utf-8')).hexdigest()
    conn = get_db()
    try:
        ensure_visit_table(conn)
        cursor = conn.cursor()
        cursor.execute(
            '''
            INSERT INTO visit_events (visitor_hash, kind, target, visited_on)
            VALUES (%s, %s, %s, CURRENT_DATE)
            ON CONFLICT (visitor_hash, kind, target, visited_on) DO NOTHING
            ''',
            (visitor_hash, kind, target),
        )
        recorded = cursor.rowcount == 1
        conn.commit()
    finally:
        conn.close()
    return jsonify({'success': True, 'recorded': recorded})

@app.route('/api/visits/stats', methods=['GET'])
@admin_required
def get_visit_stats():
    conn = get_db()
    try:
        ensure_visit_table(conn)
        day_rows = conn.execute(
            '''
            SELECT d.day::date AS visited_on, COUNT(v.id) AS total
            FROM generate_series(
                CURRENT_DATE - INTERVAL '6 days',
                CURRENT_DATE,
                INTERVAL '1 day'
            ) AS d(day)
            LEFT JOIN visit_events v ON v.visited_on = d.day::date
            GROUP BY d.day
            ORDER BY d.day
            '''
        ).fetchall()
        days = [
            {'date': row['visited_on'].isoformat(), 'count': int(row['total'] or 0)}
            for row in day_rows
        ]

        def count_since(condition, params=()):
            row = conn.execute(
                f'SELECT COUNT(*) AS total FROM visit_events WHERE {condition}',
                params,
            ).fetchone()
            return int(row['total'] or 0)

        month = count_since(f"visited_on >= {month_start_sql(0)}")
        previous_month = count_since(
            f"visited_on >= {month_start_sql(1)} AND visited_on < {month_start_sql(0)}"
        )
        catalog_month = count_since(
            f"kind = 'catalog' AND visited_on >= {month_start_sql(0)}"
        )
        order_row = conn.execute(
            '''
            SELECT COUNT(*) AS total FROM orders
            WHERE created_at >= to_char(date_trunc('month', CURRENT_DATE), 'YYYY-MM-DD')
            '''
        ).fetchone()
        orders_month = int(order_row['total'] or 0)
        product_rows = conn.execute(
            '''
            SELECT v.target, COUNT(*) AS views, COALESCE(p.name, '') AS name
            FROM visit_events v
            LEFT JOIN products p ON p.id::text = v.target
            WHERE v.kind = 'product'
              AND v.visited_on >= CURRENT_DATE - INTERVAL '29 days'
            GROUP BY v.target, p.name
            ORDER BY views DESC, v.target
            LIMIT 5
            '''
        ).fetchall()
    finally:
        conn.close()

    change = None
    if previous_month > 0:
        change = round((month - previous_month) * 100 / previous_month, 1)
    conversion = None
    if catalog_month > 0:
        conversion = round(orders_month * 100 / catalog_month, 1)

    return jsonify({
        'today': days[-1]['count'] if days else 0,
        'month': month,
        'previous_month': previous_month,
        'month_change': change,
        'catalog_visits_month': catalog_month,
        'orders_month': orders_month,
        'conversion': conversion,
        'days': days,
        'products': [
            {
                'id': row['target'],
                'name': row['name'] or f"Produit {row['target']}",
                'views': int(row['views']),
            }
            for row in product_rows
        ],
    })

@app.route('/api/upload', methods=['POST'])
@admin_required
def upload_file():
    if 'file' not in request.files: return jsonify({'error': 'No file'}), 400
    file = request.files['file']
    if file.filename == '': return jsonify({'error': 'No file selected'}), 400
    if not allowed_file(file.filename):
        return jsonify({'error': 'Invalid file type'}), 400
    if not is_valid_image_content(file):
        return jsonify({'error': 'Invalid image content'}), 400
    filename = secure_filename(file.filename)
    if not filename or not allowed_file(filename):
        return jsonify({'error': 'Invalid file type'}), 400
    timestamp = str(int(time.time() * 1000))
    name, ext = os.path.splitext(filename)
    filename = f"{name}_{timestamp}{ext}"
    destination = os.path.join(app.config['UPLOAD_FOLDER'], filename)
    file.save(destination)
    return jsonify({'success': True, 'filename': filename})

# Cache mémoire simple pour les statistiques (évite de spammer la base de données)
stats_cache = {
    'data': None,
    'last_updated': 0
}
STATS_CACHE_TTL = 60  # Durée de vie du cache en secondes (1 minute)

@app.route('/api/stats', methods=['GET'])
@admin_required
def get_stats():
    global stats_cache
    import time
    current_time = time.time()
    
    # Si le cache est valide, on le retourne directement
    if stats_cache['data'] and (current_time - stats_cache['last_updated'] < STATS_CACHE_TTL):
        return jsonify(stats_cache['data'])
        
    conn = get_db()
    # Calcul des statistiques (Opération coûteuse)
    orders = conn.execute('SELECT SUM(total_price) as revenue, COUNT(*) as count FROM orders').fetchone()
    products = conn.execute('SELECT COUNT(*) as count FROM products').fetchone()
    users = conn.execute('SELECT COUNT(*) as count FROM users').fetchone()
    conn.close()
    
    # Sécurisation des valeurs retournées (uniquement le nécessaire)
    stats_data = {
        'revenue': round(orders['revenue'] or 0, 2),
        'orders': orders['count'] or 0,
        'products': products['count'] or 0,
        'users': users['count'] or 0
    }
    
    # Mise à jour du cache
    stats_cache['data'] = stats_data
    stats_cache['last_updated'] = current_time
    
    return jsonify(stats_data)

@app.route('/api/user/stats', methods=['GET'])
def get_user_stats():
    """Route alternative pour les utilisateurs classiques : renvoie uniquement LEURS statistiques"""
    user_id = session.get('user_id')
    if not user_id:
        return jsonify({'error': 'Non authentifié. Veuillez vous connecter.'}), 401
        
    conn = get_db()
    # On filtre strictement avec le user_id de la session
    user_orders = conn.execute('SELECT COUNT(*) as count, SUM(total_price) as total_spent FROM orders WHERE user_id = %s', (user_id,)).fetchone()
    conn.close()
    
    return jsonify({
        'orders_count': user_orders['count'] or 0,
        'total_spent': round(user_orders['total_spent'] or 0, 2)
    })

@app.route('/api/users', methods=['GET'])
@admin_required
def get_users():
    # Récupération des paramètres de filtrage (Bonus)
    role_filter = request.args.get('role', '').strip()
    search_query = request.args.get('search', '').strip()
    
    query = 'SELECT id, email, name, role FROM users WHERE 1=1'
    params = []
    
    if role_filter:
        query += ' AND role = %s'
        params.append(role_filter)
        
    if search_query:
        query += ' AND (name LIKE %s OR email LIKE %s)'
        search_term = f'%{search_query}%'
        params.extend([search_term, search_term])
        
    query += ' ORDER BY id DESC'
    
    conn = get_db()
    users = conn.execute(query, params).fetchall()
    conn.close()
    
    # Filtrage strict en Python pour s'assurer de ne JAMAIS envoyer de données sensibles
    safe_users = []
    for u in users:
        safe_users.append({
            'id': u['id'],
            'email': u['email'],
            'name': u['name'],
            'role': u['role']
        })
        
    return jsonify(safe_users)

# Initialisation de la base de données au démarrage (indispensable sous Gunicorn)
init_db()

if __name__ == '__main__':
    app.run(debug=True, port=5000)

