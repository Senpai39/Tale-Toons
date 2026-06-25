const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const crypto = require('crypto');

// Database file path — use DB_PATH env var in production for persistent storage
const dbPath = process.env.DB_PATH || path.join(__dirname, 'taletones.db');

// Create connection
let db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Database connection error:', err);
  } else {
    console.log(`✅ Connected to SQLite database at ${dbPath}`);
    // Enable WAL mode for concurrent reads/writes (critical for multi-user)
    db.run('PRAGMA journal_mode = WAL;', (walErr) => {
      if (walErr) console.error('Failed to enable WAL mode:', walErr);
      else console.log('✅ WAL journal mode enabled');
    });
    // Prevent "Database is locked" errors with 5s timeout
    db.run('PRAGMA busy_timeout = 5000;', (busyErr) => {
      if (busyErr) console.error('Failed to set busy_timeout:', busyErr);
      else console.log('✅ Busy timeout set to 5000ms');
    });
    initializeDatabase();
  }
});

// ==================== DATABASE INITIALIZATION ====================

function initializeDatabase() {
  // Enable foreign keys
  db.run('PRAGMA foreign_keys = ON');

  // 1. Create PARENTS table (formerly users)
  db.run(`
    CREATE TABLE IF NOT EXISTS parents (
      user_id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      name TEXT NOT NULL,
      parent_profile_pin TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `, (err) => {
    if (err) console.error('Error creating parents table:', err);
    else console.log('✅ Parents table initialized');
  });

  // 2. Create CHILDREN table
  db.run(`
    CREATE TABLE IF NOT EXISTS children (
      child_id TEXT PRIMARY KEY,
      parent_id TEXT NOT NULL,
      name TEXT NOT NULL,
      age INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (parent_id) REFERENCES parents(user_id) ON DELETE CASCADE
    )
  `, (err) => {
    if (err) console.error('Error creating children table:', err);
    else console.log('✅ Children table initialized');
  });

  // 3. Create FILTERS table (per-child filters)
  db.run(`
    CREATE TABLE IF NOT EXISTS filters (
      filter_id TEXT PRIMARY KEY,
      child_id TEXT NOT NULL,
      blocked_words TEXT,
      blocked_categories TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (child_id) REFERENCES children(child_id) ON DELETE CASCADE
    )
  `, (err) => {
    if (err) console.error('Error creating filters table:', err);
    else {
      console.log('✅ Filters table initialized (per-child)');
      // Migrate: if old table has parent_id column, recreate with child_id
      db.all(`PRAGMA table_info(filters)`, [], (pragmaErr, columns) => {
        if (!pragmaErr && columns) {
          const hasParentId = columns.some(col => col.name === 'parent_id');
          const hasBlockedCategories = columns.some(col => col.name === 'blocked_categories');
          if (hasParentId) {
            console.log('📦 Migrating filters table: replacing parent_id with child_id...');
            db.serialize(() => {
              db.run('DROP TABLE IF EXISTS filters');
              db.run(`
                CREATE TABLE filters (
                  filter_id TEXT PRIMARY KEY,
                  child_id TEXT NOT NULL,
                  blocked_words TEXT,
                  blocked_categories TEXT,
                  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                  FOREIGN KEY (child_id) REFERENCES children(child_id) ON DELETE CASCADE
                )
              `, (migrateErr) => {
                if (migrateErr) console.error('Error migrating filters table:', migrateErr);
                else console.log('✅ Filters table migrated to per-child schema');
              });
            });
          } else if (!hasBlockedCategories) {
            db.run('ALTER TABLE filters ADD COLUMN blocked_categories TEXT', (alterErr) => {
              if (alterErr && !alterErr.message.includes('duplicate')) {
                console.error('Error adding blocked_categories column:', alterErr);
              } else {
                console.log('✅ Added blocked_categories column to filters');
              }
            });
          }
        }
      });
    }
  });

  // 4. Create ACTIVITY_LOGS table
  db.run(`
    CREATE TABLE IF NOT EXISTS activity_logs (
      log_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      action TEXT NOT NULL,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES parents(user_id) ON DELETE CASCADE
    )
  `, (err) => {
    if (err) console.error('Error creating activity_logs table:', err);
    else console.log('✅ ActivityLogs table initialized');
  });

  // 5. Create STORIES table
  db.run(`
    CREATE TABLE IF NOT EXISTS stories (
      story_id TEXT PRIMARY KEY,
      parent_id TEXT NOT NULL,
      child_id TEXT,
      title TEXT NOT NULL,
      content TEXT,
      status TEXT DEFAULT 'draft',
      prompt TEXT,
      tone TEXT,
      ageGroup TEXT,
      character_seed INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (parent_id) REFERENCES parents(user_id) ON DELETE CASCADE,
      FOREIGN KEY (child_id) REFERENCES children(child_id) ON DELETE CASCADE
    )
  `, (err) => {
    if (err) console.error('Error creating stories table:', err);
    else console.log('✅ Stories table initialized with prompt, tone, ageGroup columns');
  });

  // 5.5. Migrate existing stories table to add parent_id column and fix child_id constraint
  // Use a small delay to ensure CREATE TABLE completes first
  setTimeout(() => {
    db.all(`PRAGMA table_info(stories)`, [], (err, columns) => {
      if (!err && columns) {
        const columnNames = columns.map(col => col.name);
        console.log('📋 Current stories table columns:', columnNames.join(', '));

        const hasParentId = columns.some(col => col.name === 'parent_id');
        if (!hasParentId) {
          console.log('⚠️ Running parent_id migration...');
          console.log('📦 Migrating stories table: Adding parent_id column...');
          db.run(`ALTER TABLE stories ADD COLUMN parent_id TEXT`, (err) => {
            if (err) {
              console.error('Error adding parent_id column:', err);
            } else {
              console.log('✅ Added parent_id column to stories table');
            }
          });
        }
        
        const hasCharacterSeed = columns.some(col => col.name === 'character_seed');
        if (!hasCharacterSeed) {
          console.log('⚠️ Migrating stories table to add character_seed column...');
          db.run(`ALTER TABLE stories ADD COLUMN character_seed INTEGER DEFAULT NULL`, (err) => {
            if (err) console.error('❌ Error adding character_seed to stories:', err);
            else console.log('✅ Added character_seed column to stories');
          });
        }

        // Add prompt, tone, and ageGroup columns if they don't exist
        // Check and add columns sequentially to ensure they're added
        const checkAndAddColumn = (columnName, callback) => {
          const hasColumn = columns.some(col => col.name === columnName);
          if (!hasColumn) {
            console.log(`📦 Migrating stories table: Adding ${columnName} column...`);
            db.run(`ALTER TABLE stories ADD COLUMN ${columnName} TEXT`, (err) => {
              if (err) {
                // If column already exists (race condition), that's okay
                if (err.message && err.message.includes('duplicate column')) {
                  console.log(`✅ ${columnName} column already exists (duplicate detected)`);
                  callback(null);
                } else {
                  console.error(`❌ Error adding ${columnName} column:`, err);
                  callback(err);
                }
              } else {
                console.log(`✅ Added ${columnName} column to stories table`);
                callback(null);
              }
            });
          } else {
            console.log(`✅ ${columnName} column already exists`);
            callback(null);
          }
        };

        // Add columns sequentially
        checkAndAddColumn('prompt', (err1) => {
          if (!err1) {
            checkAndAddColumn('tone', (err2) => {
              if (!err2) {
                checkAndAddColumn('ageGroup', (err3) => {
                  if (!err3) {
                    checkAndAddColumn('episode_number', (err4) => {
                      if (!err4) {
                        checkAndAddColumn('series_id', (err5) => {
                          if (!err5) {
                            console.log('✅ All story history columns migration completed (including episode support)');
                          }
                        });
                      }
                    });
                  }
                });
              }
            });
          }
        });
      } else {
        console.error('❌ Error checking stories table columns:', err);
      }

      // SQLite doesn't support ALTER COLUMN to change NOT NULL, so we need to recreate the table
      // This check needs to be inside the callback where columns is available
      if (!err && columns) {
        const childIdColumn = columns.find(col => col.name === 'child_id');
        if (childIdColumn && childIdColumn.notnull === 1) {
          console.log('📦 Migrating stories table: Making child_id nullable...');
          // Recreate table with nullable child_id
          db.serialize(() => {
            db.run(`CREATE TABLE stories_new (
              story_id TEXT PRIMARY KEY,
              parent_id TEXT NOT NULL,
              child_id TEXT,
              title TEXT NOT NULL,
              content TEXT,
              status TEXT DEFAULT 'draft',
              prompt TEXT,
              tone TEXT,
              ageGroup TEXT,
              created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
              FOREIGN KEY (parent_id) REFERENCES parents(user_id) ON DELETE CASCADE,
              FOREIGN KEY (child_id) REFERENCES children(child_id) ON DELETE CASCADE
            )`, (err) => {
              if (err) {
                console.error('Error creating new stories table:', err);
              } else {
                db.run(`INSERT INTO stories_new SELECT story_id, COALESCE(parent_id, '') as parent_id, child_id, title, content, status, prompt, tone, ageGroup, created_at FROM stories`, (err) => {
                  if (err) {
                    console.error('Error copying data:', err);
                  } else {
                    db.run(`DROP TABLE stories`, (err) => {
                      if (err) {
                        console.error('Error dropping old table:', err);
                      } else {
                        db.run(`ALTER TABLE stories_new RENAME TO stories`, (err) => {
                          if (err) {
                            console.error('Error renaming table:', err);
                          } else {
                            console.log('✅ Made child_id nullable in stories table');
                          }
                        });
                      }
                    });
                  }
                });
              }
            });
          });
        }
      }
    });
  }, 100); // Small delay to ensure CREATE TABLE completes

  // 6. Create CHARACTERS table
  db.run(`
    CREATE TABLE IF NOT EXISTS characters (
      character_id TEXT PRIMARY KEY,
      story_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      image_path TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (story_id) REFERENCES stories(story_id) ON DELETE CASCADE
    )
  `, (err) => {
    if (err) console.error('Error creating characters table:', err);
    else console.log('✅ Characters table initialized');
  });

  // 7. Create SCENES table
  db.run(`
    CREATE TABLE IF NOT EXISTS scenes (
      scene_id TEXT PRIMARY KEY,
      story_id TEXT NOT NULL,
      description TEXT,
      image_path TEXT,
      audio_path TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (story_id) REFERENCES stories(story_id) ON DELETE CASCADE
    )
  `, (err) => {
    if (err) console.error('Error creating scenes table:', err);
    else console.log('✅ Scenes table initialized');
  });

  // 7. Create VIDEOS table
  db.run(`
    CREATE TABLE IF NOT EXISTS videos (
      video_id TEXT PRIMARY KEY,
      story_id TEXT NOT NULL,
      file_path TEXT NOT NULL,
      duration INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (story_id) REFERENCES stories(story_id) ON DELETE CASCADE
    )
  `, (err) => {
    if (err) console.error('Error creating videos table:', err);
    else console.log('✅ Videos table initialized');
  });

  // Keep OTP table for auth
  db.run(`
    CREATE TABLE IF NOT EXISTS otps (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      otp TEXT NOT NULL UNIQUE,
      verified INTEGER DEFAULT 0,
      expiresAt DATETIME NOT NULL,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(email, otp)
    )
  `, (err) => {
    if (err) console.error('Error creating otps table:', err);
    else console.log('✅ OTPs table initialized');
  });

  // Keep verification logs for auth
  db.run(`
    CREATE TABLE IF NOT EXISTS verification_logs (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      action TEXT NOT NULL,
      status TEXT NOT NULL,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `, (err) => {
    if (err) console.error('Error creating verification_logs table:', err);
    else console.log('✅ Verification logs table initialized');
  });

  // 10. Create PROGRESS table
  db.run(`
    CREATE TABLE IF NOT EXISTS progress (
      progress_id TEXT PRIMARY KEY,
      child_id TEXT NOT NULL,
      story_id TEXT NOT NULL,
      completion_percentage INTEGER,
      watched_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (child_id) REFERENCES children(child_id) ON DELETE CASCADE,
      FOREIGN KEY (story_id) REFERENCES stories(story_id) ON DELETE CASCADE
    )
  `, (err) => {
    if (err) console.error('Error creating progress table:', err);
    else console.log('✅ Progress table initialized');
  });
}

// ==================== UTILITY FUNCTIONS ====================

function generateId() {
  return crypto.randomBytes(16).toString('hex');
}

function hashPassword(password) {
  // In production, use bcrypt for better security
  return crypto.createHash('sha256').update(password).digest('hex');
}

// ==================== PARENT (USER) OPERATIONS ====================

function createParent(email, password, name) {
  return new Promise((resolve, reject) => {
    const user_id = generateId();
    const hashedPassword = hashPassword(password);
    const now = new Date().toISOString();

    db.run(
      'INSERT INTO parents (user_id, email, password, name, parent_profile_pin, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [user_id, email, hashedPassword, name, null, now, now],
      function (err) {
        if (err) {
          console.error('Error creating parent:', err);
          resolve(null);
        } else {
          resolve({
            user_id,
            email,
            name,
            created_at: now
          });
        }
      }
    );
  });
}

function getParentByEmail(email) {
  return new Promise((resolve, reject) => {
    db.get(
      'SELECT user_id, email, name, created_at FROM parents WHERE email = ?',
      [email],
      (err, row) => {
        if (err) {
          console.error('Error fetching parent:', err);
          resolve(null);
        } else {
          resolve(row || null);
        }
      }
    );
  });
}

function authenticateParent(email, password) {
  return new Promise((resolve, reject) => {
    const hashedPassword = hashPassword(password);

    db.get(
      'SELECT user_id, email, name, created_at FROM parents WHERE email = ? AND password = ?',
      [email, hashedPassword],
      (err, row) => {
        if (err) {
          console.error('Error authenticating parent:', err);
          resolve(null);
        } else {
          resolve(row || null);
        }
      }
    );
  });
}

function getAllParents() {
  return new Promise((resolve, reject) => {
    db.all(
      'SELECT user_id, email, name, created_at FROM parents',
      [],
      (err, rows) => {
        if (err) {
          console.error('Error fetching parents:', err);
          resolve([]);
        } else {
          resolve(rows || []);
        }
      }
    );
  });
}

function setParentPin(email, pin) {
  return new Promise((resolve, reject) => {
    // Hash the PIN
    const hashedPin = hashPassword(pin);
    const now = new Date().toISOString();

    db.run(
      'UPDATE parents SET parent_profile_pin = ?, updated_at = ? WHERE email = ?',
      [hashedPin, now, email],
      function (err) {
        if (err) {
          console.error('Error setting parent PIN:', err);
          resolve(false);
        } else {
          resolve(true);
        }
      }
    );
  });
}

function verifyParentPin(email, pin) {
  return new Promise((resolve, reject) => {
    const hashedPin = hashPassword(pin);

    db.get(
      'SELECT user_id FROM parents WHERE email = ? AND parent_profile_pin = ?',
      [email, hashedPin],
      (err, row) => {
        if (err) {
          console.error('Error verifying parent PIN:', err);
          resolve(false);
        } else {
          resolve(!!row);
        }
      }
    );
  });
}

// ==================== CHILD OPERATIONS ====================

function createChild(parent_id, name, age) {
  return new Promise((resolve, reject) => {
    const child_id = generateId();
    const now = new Date().toISOString();

    db.run(
      'INSERT INTO children (child_id, parent_id, name, age, created_at) VALUES (?, ?, ?, ?, ?)',
      [child_id, parent_id, name, age, now],
      function (err) {
        if (err) {
          console.error('Error creating child:', err);
          resolve(null);
        } else {
          resolve({
            child_id,
            parent_id,
            name,
            age,
            created_at: now
          });
        }
      }
    );
  });
}

function getChildren(parent_id) {
  return new Promise((resolve, reject) => {
    db.all(
      'SELECT child_id, parent_id, name, age, created_at FROM children WHERE parent_id = ?',
      [parent_id],
      (err, rows) => {
        if (err) {
          console.error('Error fetching children:', err);
          resolve([]);
        } else {
          resolve(rows || []);
        }
      }
    );
  });
}

function updateChild(child_id, name, age) {
  return new Promise((resolve, reject) => {
    const now = new Date().toISOString();
    db.run(
      'UPDATE children SET name = ?, age = ? WHERE child_id = ?',
      [name, age, child_id],
      function (err) {
        if (err) {
          console.error('Error updating child:', err);
          resolve(false);
        } else {
          resolve(true);
        }
      }
    );
  });
}

function deleteChild(child_id) {
  return new Promise((resolve, reject) => {
    db.run(
      'DELETE FROM children WHERE child_id = ?',
      [child_id],
      function (err) {
        if (err) {
          console.error('Error deleting child:', err);
          resolve(false);
        } else {
          resolve(true);
        }
      }
    );
  });
}

// ==================== OTP OPERATIONS ====================

function saveOTP(email, otp, expiresAt) {
  return new Promise((resolve, reject) => {
    const id = generateId();
    const now = new Date().toISOString();

    // Delete any existing OTP for this email first
    db.run('DELETE FROM otps WHERE email = ?', [email], (err) => {
      if (err) {
        console.error('Error deleting old OTP:', err);
        resolve(false);
        return;
      }

      // Insert new OTP
      db.run(
        'INSERT INTO otps (id, email, otp, verified, expiresAt, createdAt) VALUES (?, ?, ?, ?, ?, ?)',
        [id, email, otp, 0, expiresAt.toISOString(), now],
        function (err) {
          if (err) {
            console.error('Error saving OTP:', err);
            resolve(false);
          } else {
            console.log(`✅ OTP saved for ${email}`);
            resolve(true);
          }
        }
      );
    });
  });
}

function getOTPByEmail(email) {
  return new Promise((resolve, reject) => {
    db.get(
      'SELECT id, email, otp, verified, expiresAt FROM otps WHERE email = ? ORDER BY createdAt DESC LIMIT 1',
      [email],
      (err, row) => {
        if (err) {
          console.error('Error fetching OTP:', err);
          resolve(null);
        } else {
          resolve(row || null);
        }
      }
    );
  });
}

function markOTPAsVerified(email) {
  return new Promise((resolve, reject) => {
    db.run(
      'UPDATE otps SET verified = 1 WHERE email = ?',
      [email],
      (err) => {
        if (err) {
          console.error('Error marking OTP as verified:', err);
          resolve(false);
        } else {
          console.log(`✅ OTP marked as verified for ${email}`);
          resolve(true);
        }
      }
    );
  });
}

function deleteOTP(email) {
  return new Promise((resolve, reject) => {
    db.run(
      'DELETE FROM otps WHERE email = ?',
      [email],
      (err) => {
        if (err) {
          console.error('Error deleting OTP:', err);
          resolve(false);
        } else {
          resolve(true);
        }
      }
    );
  });
}

// ==================== VERIFICATION LOGS ====================

function logVerificationAction(email, action, status) {
  const id = generateId();
  const now = new Date().toISOString();

  db.run(
    'INSERT INTO verification_logs (id, email, action, status, createdAt) VALUES (?, ?, ?, ?, ?)',
    [id, email, action, status, now],
    (err) => {
      if (err) console.error('Error logging verification action:', err);
    }
  );
}

// ==================== STORY OPERATIONS ====================

function createStory(parent_id, child_id, title, content, status, prompt, tone, ageGroup, character_seed, existingStoryId) {
  return new Promise((resolve, reject) => {
    // Use the provided storyId (from the Python AI service) if available, otherwise generate one
    const story_id = existingStoryId || generateId();
    const now = new Date().toISOString();

    console.log(`\n📝 Creating story in database:`);
    console.log(`   Story ID: ${story_id}`);
    console.log(`   Title: ${title}`);
    console.log(`   Prompt: ${prompt || '(null)'}`);
    console.log(`   Tone: ${tone || '(null)'}`);
    console.log(`   Age Group: ${ageGroup || '(null)'}`);
    console.log(`   Character Seed: ${character_seed || '(null)'}`);
    console.log(`   Content length: ${content ? content.length : 0}`);

    db.run(
      'INSERT INTO stories (story_id, parent_id, child_id, title, content, status, prompt, tone, ageGroup, character_seed, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [story_id, parent_id, child_id, title, content, status || 'draft', prompt || null, tone || null, ageGroup || null, character_seed || null, now],
      function (err) {
        if (err) {
          console.error('❌ Error creating story:', err);
          console.error('   Error message:', err.message);
          console.error('   Error code:', err.code);
          // If column doesn't exist, try without the new columns
          if (err.message && err.message.includes('no such column')) {
            console.log('⚠️  Column missing, trying without prompt/tone/ageGroup/character_seed...');
            db.run(
              'INSERT INTO stories (story_id, parent_id, child_id, title, content, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
              [story_id, parent_id, child_id, title, content, status || 'draft', now],
              function (err2) {
                if (err2) {
                  console.error('❌ Error creating story (fallback):', err2);
                  resolve(null);
                } else {
                  console.log('✅ Story created (without prompt/tone/ageGroup/character_seed)');
                  resolve({
                    story_id,
                    parent_id,
                    child_id,
                    title,
                    content,
                    status: status || 'draft',
                    prompt: null,
                    tone: null,
                    ageGroup: null,
                    character_seed: null,
                    created_at: now
                  });
                }
              }
            );
          } else {
            resolve(null);
          }
        } else {
          console.log('✅ Story created successfully with all fields');
          resolve({
            story_id,
            parent_id,
            child_id,
            title,
            content,
            status: status || 'draft',
            prompt: prompt || null,
            tone: tone || null,
            ageGroup: ageGroup || null,
            created_at: now
          });
        }
      }
    );
  });
}

function getStories(parent_id) {
  return new Promise((resolve, reject) => {
    // Get all stories for the parent, optionally joining with child info
    const query = `
      SELECT s.*, c.name as child_name 
      FROM stories s 
      LEFT JOIN children c ON s.child_id = c.child_id 
      WHERE s.parent_id = ? 
      ORDER BY s.created_at DESC
    `;

    db.all(query, [parent_id], (err, rows) => {
      if (err) {
        console.error('Error fetching stories:', err);
        resolve([]);
      } else {
        resolve(rows || []);
      }
    });
  });
}

function getStoryById(story_id) {
  return new Promise((resolve, reject) => {
    db.get('SELECT * FROM stories WHERE story_id = ?', [story_id], (err, row) => {
      if (err) {
        console.error('Error fetching story:', err);
        resolve(null);
      } else {
        if (row) {
          console.log(`\n📖 Retrieved story from database:`);
          console.log(`   Story ID: ${row.story_id}`);
          console.log(`   Title: ${row.title}`);
          console.log(`   Prompt: ${row.prompt || '(null/empty)'}`);
          console.log(`   Tone: ${row.tone || '(null/empty)'}`);
          console.log(`   Age Group: ${row.ageGroup || '(null/empty)'}`);
          console.log(`   Row keys:`, Object.keys(row));
        }
        resolve(row || null);
      }
    });
  });
}


function getEpisodesBySeries(series_id) {
  return new Promise((resolve, reject) => {
    db.all(
      `SELECT s.*, c.name as child_name 
       FROM stories s 
       LEFT JOIN children c ON s.child_id = c.child_id 
       WHERE s.series_id = ? 
       ORDER BY CAST(s.episode_number AS INTEGER) ASC`,
      [series_id],
      (err, rows) => {
        if (err) {
          console.error('Error fetching episodes:', err);
          resolve([]);
        } else {
          resolve(rows || []);
        }
      }
    );
  });
}


// ==================== PROGRESS OPERATIONS ====================

function recordProgress(child_id, story_id, completion_percentage) {
  return new Promise((resolve, reject) => {
    const progress_id = generateId();
    const now = new Date().toISOString();

    db.run(
      'INSERT INTO progress (progress_id, child_id, story_id, completion_percentage, watched_at) VALUES (?, ?, ?, ?, ?)',
      [progress_id, child_id, story_id, completion_percentage, now],
      (err) => {
        if (err) {
          console.error('Error recording progress:', err);
          resolve(false);
        } else {
          resolve(true);
        }
      }
    );
  });
}

function getChildProgress(child_id) {
  return new Promise((resolve, reject) => {
    const query = `
      SELECT p.*, s.title as story_title 
      FROM progress p 
      JOIN stories s ON p.story_id = s.story_id 
      WHERE p.child_id = ? 
      ORDER BY p.watched_at DESC
    `;

    db.all(query, [child_id], (err, rows) => {
      if (err) {
        console.error('Error fetching progress:', err);
        resolve([]);
      } else {
        resolve(rows || []);
      }
    });
  });
}

// ==================== ANALYTICS OPERATIONS ====================

function getAnalytics(parent_id) {
  return new Promise(async (resolve, reject) => {
    try {
      // 1. Total Children
      const children = await new Promise((res) => {
        db.all('SELECT child_id FROM children WHERE parent_id = ?', [parent_id], (err, rows) => res(rows || []));
      });

      // 2. Total Stories (for all children)
      const stories = await new Promise((res) => {
        db.all(`
          SELECT s.* 
          FROM stories s 
          LEFT JOIN children c ON s.child_id = c.child_id 
          WHERE s.parent_id = ?
        `, [parent_id], (err, rows) => res(rows || []));
      });

      // 3. Recent Activity (last 5 stories)
      const recentActivity = stories
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        .slice(0, 5)
        .map(s => ({
          id: s.story_id,
          title: s.title,
          createdAt: s.created_at
        }));

      const storiesByTone = {};
      const storiesByAge = {};

      resolve({
        totalStories: stories.length,
        totalChildren: children.length,
        storiesByTone,
        storiesByAge,
        recentActivity
      });

    } catch (error) {
      console.error('Error fetching analytics:', error);
      resolve(null);
    }
  });
}

function getFiltersByChild(child_id) {
  return new Promise((resolve, reject) => {
    db.get(
      'SELECT filter_id, child_id, blocked_words, blocked_categories FROM filters WHERE child_id = ?',
      [child_id],
      (err, row) => {
        if (err) {
          console.error('Error fetching filters:', err);
          resolve(null);
        } else {
          resolve(row || null);
        }
      }
    );
  });
}

function updateFilters(child_id, blocked_words, blocked_categories) {
  return new Promise((resolve, reject) => {
    const filter_id = generateId();
    const now = new Date().toISOString();

    // Check if filter exists
    db.get('SELECT filter_id FROM filters WHERE child_id = ?', [child_id], (err, row) => {
      if (err) {
        console.error('Error checking filters:', err);
        resolve(false);
        return;
      }

      if (row) {
        // Update
        db.run(
          'UPDATE filters SET blocked_words = ?, blocked_categories = ? WHERE child_id = ?',
          [blocked_words, blocked_categories, child_id],
          (err) => {
            if (err) {
              console.error('Error updating filters:', err);
              resolve(false);
            } else {
              resolve(true);
            }
          }
        );
      } else {
        // Insert
        db.run(
          'INSERT INTO filters (filter_id, child_id, blocked_words, blocked_categories, created_at) VALUES (?, ?, ?, ?, ?)',
          [filter_id, child_id, blocked_words, blocked_categories, now],
          (err) => {
            if (err) {
              console.error('Error creating filters:', err);
              resolve(false);
            } else {
              resolve(true);
            }
          }
        );
      }
    });
  });
}

// ==================== CHARACTER OPERATIONS ====================

function createCharacter(story_id, name, description, image_path) {
  return new Promise((resolve, reject) => {
    const character_id = generateId();
    const now = new Date().toISOString();

    db.run(
      'INSERT INTO characters (character_id, story_id, name, description, image_path, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [character_id, story_id, name, description || null, image_path || null, now],
      function (err) {
        if (err) {
          console.error('Error creating character:', err);
          resolve(null);
        } else {
          console.log(`✅ Character saved to database: ${name} (ID: ${character_id})`);
          resolve({
            character_id,
            story_id,
            name,
            description,
            image_path,
            created_at: now
          });
        }
      }
    );
  });
}

function getCharactersByStory(story_id) {
  return new Promise((resolve, reject) => {
    db.all(
      'SELECT character_id, story_id, name, description, image_path, created_at FROM characters WHERE story_id = ? ORDER BY created_at ASC',
      [story_id],
      (err, rows) => {
        if (err) {
          console.error('Error fetching characters:', err);
          resolve([]);
        } else {
          resolve(rows || []);
        }
      }
    );
  });
}

function updateCharacterImage(character_id, image_path) {
  return new Promise((resolve, reject) => {
    db.run(
      'UPDATE characters SET image_path = ? WHERE character_id = ?',
      [image_path, character_id],
      function (err) {
        if (err) {
          console.error('Error updating character image:', err);
          resolve(false);
        } else {
          resolve(true);
        }
      }
    );
  });
}

// ==================== SCENE OPERATIONS ====================

function createScene(story_id, description, image_path, audio_path) {
  return new Promise((resolve, reject) => {
    const scene_id = generateId();
    const now = new Date().toISOString();

    db.run(
      'INSERT INTO scenes (scene_id, story_id, description, image_path, audio_path, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [scene_id, story_id, description, image_path, audio_path, now],
      function (err) {
        if (err) {
          console.error('Error creating scene:', err);
          resolve(null);
        } else {
          resolve({
            scene_id,
            story_id,
            description,
            image_path,
            audio_path,
            created_at: now
          });
        }
      }
    );
  });
}

function updateSceneImage(scene_id, image_path) {
  return new Promise((resolve, reject) => {
    db.run(
      'UPDATE scenes SET image_path = ? WHERE scene_id = ?',
      [image_path, scene_id],
      function (err) {
        if (err) {
          console.error('Error updating scene image:', err);
          resolve(false);
        } else {
          resolve(true);
        }
      }
    );
  });
}

function getScenesByStory(story_id) {
  return new Promise((resolve, reject) => {
    db.all(
      'SELECT scene_id, story_id, description, image_path, audio_path, created_at FROM scenes WHERE story_id = ? ORDER BY created_at ASC',
      [story_id],
      (err, rows) => {
        if (err) {
          console.error('Error fetching scenes:', err);
          resolve([]);
        } else {
          resolve(rows || []);
        }
      }
    );
  });
}

function createOrUpdateSceneByIndex(story_id, scene_index, description, image_path, scenery_prompt) {
  return new Promise((resolve, reject) => {
    // Check if scene already exists for this story and index
    db.get(
      'SELECT scene_id FROM scenes WHERE story_id = ? AND description LIKE ?',
      [story_id, `%scene ${scene_index}%`],
      (err, existing) => {
        if (err) {
          console.error('Error checking existing scene:', err);
          resolve(null);
          return;
        }

        if (existing) {
          // Update existing scene
          db.run(
            'UPDATE scenes SET image_path = ?, description = ? WHERE scene_id = ?',
            [image_path, description || scenery_prompt, existing.scene_id],
            function (updateErr) {
              if (updateErr) {
                console.error('Error updating scene:', updateErr);
                resolve(null);
              } else {
                resolve({ scene_id: existing.scene_id, updated: true });
              }
            }
          );
        } else {
          // Create new scene
          const scene_id = generateId();
          const now = new Date().toISOString();
          const full_description = description || scenery_prompt || `Scene ${scene_index}`;

          db.run(
            'INSERT INTO scenes (scene_id, story_id, description, image_path, created_at) VALUES (?, ?, ?, ?, ?)',
            [scene_id, story_id, full_description, image_path, now],
            function (insertErr) {
              if (insertErr) {
                console.error('Error creating scene:', insertErr);
                resolve(null);
              } else {
                resolve({ scene_id, updated: false });
              }
            }
          );
        }
      }
    );
  });
}

// ==================== DATABASE MANAGEMENT ====================

function clearDatabase() {
  return new Promise((resolve, reject) => {
    db.serialize(() => {
      db.run('DELETE FROM otps');
      db.run('DELETE FROM verification_logs');
      db.run('DELETE FROM parents', (err) => {
        if (err) {
          console.error('Error clearing database:', err);
          resolve(false);
        } else {
          console.log('✅ Database cleared');
          resolve(true);
        }
      });
      // Also clear other tables if needed
      db.run('DELETE FROM children');
      db.run('DELETE FROM filters');
      db.run('DELETE FROM activity_logs');
      db.run('DELETE FROM stories');
      db.run('DELETE FROM scenes');
      db.run('DELETE FROM videos');
    });
  });
}

function closeDatabase() {
  return new Promise((resolve, reject) => {
    db.close((err) => {
      if (err) {
        console.error('Error closing database:', err);
        resolve(false);
      } else {
        console.log('Database connection closed');
        resolve(true);
      }
    });
  });
}

// ==================== EXPORTS ====================

module.exports = {
  db,
  // Parent operations
  createParent,
  getParentByEmail,
  authenticateParent,
  getAllParents,
  setParentPin,
  verifyParentPin,

  // Child operations
  createChild,
  getChildren,
  updateChild,
  deleteChild,

  // OTP operations
  saveOTP,
  getOTPByEmail: (email) => {
    // Synchronous wrapper for backward compatibility
    return new Promise((resolve) => {
      db.get(
        'SELECT id, email, otp, verified, expiresAt FROM otps WHERE email = ? ORDER BY createdAt DESC LIMIT 1',
        [email],
        (err, row) => {
          resolve(row || null);
        }
      );
    });
  },
  markOTPAsVerified,
  deleteOTP,

  // Verification logs
  logVerificationAction,

  // Story operations
  createStory,
  getStories,
  getStoryById,
  getEpisodesBySeries,

  getFiltersByChild,
  updateFilters,

  // Progress operations
  recordProgress,
  getChildProgress,

  // Analytics
  getAnalytics,

  // Scene operations
  createScene,
  updateSceneImage,
  getScenesByStory,
  createOrUpdateSceneByIndex,

  // Character operations
  createCharacter,
  getCharactersByStory,
  updateCharacterImage,

  // Password update
  updatePassword(email, hashedPassword) {
    return new Promise((resolve) => {
      db.run(
        'UPDATE parents SET password = ?, updated_at = ? WHERE email = ?',
        [hashedPassword, new Date().toISOString(), email],
        function (err) {
          if (err) {
            console.error('Error updating password:', err);
            resolve(false);
          } else {
            resolve(this.changes > 0);
          }
        }
      );
    });
  }

};
