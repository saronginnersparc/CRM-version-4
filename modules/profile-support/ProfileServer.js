/**
 * @module Profile & Support
 * Apps Script reference for user profile updates.
 * Dependencies: Admin_Accounts, Agent_Accounts
 */
/* ================= SELF-SERVICE PROFILE ================= */
// ProfileServer.gs
function crmGetMyProfile(token) {
  try {
    return {
      ok: true,
      data: crmProfilePublic_(crmProfileAccount_(token))
    };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function crmSaveMyProfile(token, data) {
  var lock = LockService.getScriptLock();
  var locked = false;

  try {
    locked = lock.tryLock(10000);

    if (!locked) {
      throw new Error(
        'Another update is running. Please try again.'
      );
    }

    var account = crmProfileAccount_(token);
    data = data || {};

    crmProfileVerifyPin_(account, data.currentPin);

    var username = String(data.username || '').trim();
    var email = String(data.email || '').trim().toLowerCase();

    if (
      username &&
      !/^[A-Za-z0-9._-]{3,40}$/.test(username)
    ) {
      throw new Error(
        'Username must be 3-40 letters, numbers, dots, underscores, or hyphens.'
      );
    }

    if (
      !/^[A-Za-z0-9][A-Za-z0-9.!#$%&'*+\/=?^_`{|}~-]*@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,63}$/.test(email) ||
      email.length > 254
    ) {
      throw new Error('Enter a valid email address.');
    }

    crmProfileCheckUsername_(account, username);
    crmProfileCheckUsername_(account, email);

    var usernameColumn = account.headers.indexOf('username');
    var emailColumn = account.headers.indexOf('email');

    if (usernameColumn < 0 || emailColumn < 0) {
      throw new Error(
        'The account sheet needs username and email columns.'
      );
    }

    var oldEmail = String(
      account.row[emailColumn] || ''
    ).trim().toLowerCase();

    var emailChanged = oldEmail !== email;
    var changes = [];

    if (emailChanged) {
      crmProfileCheckUsername_(account, oldEmail);
      changes = crmProfileEmailChanges_(oldEmail, email);
    }

    changes.push({
      range: account.sheet.getRange(
        account.rowNum,
        usernameColumn + 1
      ),
      before: account.row[usernameColumn],
      after: username
    });

    changes.push({
      range: account.sheet.getRange(
        account.rowNum,
        emailColumn + 1
      ),
      before: account.row[emailColumn],
      after: email
    });

    var applied = [];

    try {
      changes.forEach(function (change) {
        applied.push(change);

        if (change.property) {
          change.store.setProperty(
            change.property,
            change.after
          );
        } else {
          change.range.setValue(change.after);
        }
      });

      SpreadsheetApp.flush();
    } catch (writeError) {
      var rollbackFailed = false;

      applied.reverse().forEach(function (change) {
        try {
          if (change.property) {
            change.store.setProperty(
              change.property,
              change.before
            );
          } else {
            change.range.setValue(change.before);
          }
        } catch (restoreError) {
          rollbackFailed = true;
        }
      });

      throw new Error(
        rollbackFailed
          ? 'Update interrupted. Ask your admin to check your account and linked records before retrying.'
          : 'Update failed and was rolled back. Please try again.'
      );
    }

    account.row[usernameColumn] = username;
    account.row[emailColumn] = email;

    if (emailChanged) {
      CacheService.getScriptCache().removeAll([
        'calendar:' + token,
        'calendar-role:' + token
      ]);
    }

    return {
      ok: true,
      data: crmProfilePublic_(account),
      signInAgain: emailChanged
    };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    if (locked) lock.releaseLock();
  }
}

/* ================= CHANGE PIN ================= */

function crmChangeMyPin(token, currentPin, newPin) {
  var lock = LockService.getScriptLock();
  var locked = false;

  try {
    locked = lock.tryLock(10000);

    if (!locked) {
      throw new Error(
        'Another update is running. Please try again.'
      );
    }

    var account = crmProfileAccount_(token);

    crmProfileVerifyPin_(account, currentPin);

    newPin = String(newPin || '');

    if (!/^\d{4}$/.test(newPin)) {
      throw new Error(
        'Your new PIN must contain exactly 4 digits.'
      );
    }

    if (newPin === String(currentPin || '')) {
      throw new Error('Use a different new PIN.');
    }

    var pinColumn = account.headers.indexOf('pin');

    if (pinColumn < 0) {
      throw new Error(
        'The account sheet has no pin column.'
      );
    }

    /*
     * Matches the existing tryLoginAgainstSheet_ behavior,
     * which compares the stored PIN directly.
     * Plain text formatting preserves leading zeros.
     */
    account.sheet
      .getRange(account.rowNum, pinColumn + 1)
      .setNumberFormat('@')
      .setValue(newPin);

    SpreadsheetApp.flush();

    CacheService.getScriptCache().removeAll([
      'calendar:' + token,
      'calendar-role:' + token
    ]);

    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    if (locked) lock.releaseLock();
  }
}

/* ================= VERIFIED ACCOUNT ================= */

function crmProfileAccount_(token) {
  token = String(token || '');

  if (!token) {
    throw new Error(
      'Please sign out and sign in again.'
    );
  }

  var email = calendarAgent_(token);
  var role = calendarSessionRole_(token);

  var sheetName = role === 'admin'
    ? SHEET_ADMIN_ACCOUNTS
    : SHEET_AGENT_ACCOUNTS;

  var account = findAccountRowByEmail_(sheetName, email);

  if (!account) {
    throw new Error('Your account was not found.');
  }

  var statusColumn = account.headers.indexOf('status');

  if (
    statusColumn < 0 ||
    String(
      account.row[statusColumn] || ''
    ).trim().toLowerCase() !== 'active'
  ) {
    throw new Error(
      'This account is inactive. Contact an admin.'
    );
  }

  account.role = role === 'admin' ? 'Admin' : 'Agent';

  return account;
}

function crmProfilePublic_(account) {
  var result = { role: account.role };

  ['id', 'name', 'email', 'username', 'phone'].forEach(
    function (key) {
      var column = account.headers.indexOf(key);

      result[key] = column < 0
        ? ''
        : String(
            account.row[column] == null
              ? ''
              : account.row[column]
          );
    }
  );

  return result;
}

/* ================= CURRENT PIN VERIFICATION ================= */

function crmProfileVerifyPin_(account, pin) {
  var id = String(
    account.row[account.headers.indexOf('id')] ||
    account.rowNum
  );

  var key =
    'crm-profile-pin:' + account.role + ':' + id;

  var cache = CacheService.getScriptCache();
  var attempts = Number(cache.get(key) || 0);

  if (attempts >= 5) {
    throw new Error(
      'Too many incorrect PIN attempts. Try again in 5 minutes.'
    );
  }

  var column = account.headers.indexOf('pin');
  var submitted = String(pin || '');

  if (
    column < 0 ||
    !submitted ||
    submitted !== String(
      account.row[column] || ''
    ).trim()
  ) {
    cache.put(key, String(attempts + 1), 300);

    throw new Error(
      'Your current PIN is incorrect.'
    );
  }

  cache.remove(key);
}

/* ================= UNIQUE EMAIL / USERNAME ================= */

function crmProfileCheckUsername_(account, username) {
  if (!username) return;

  var target = username.toLowerCase();

  [
    SHEET_ADMIN_ACCOUNTS,
    SHEET_AGENT_ACCOUNTS
  ].forEach(function (sheetName) {
    var sheet = getSpreadsheet().getSheetByName(sheetName);

    if (!sheet) return;

    var values = sheet.getDataRange().getValues();

    if (!values.length) return;

    var headers = values[0];

    for (var row = 1; row < values.length; row++) {
      var isOwnRow =
        sheet.getSheetId() === account.sheet.getSheetId() &&
        row + 1 === account.rowNum;

      if (isOwnRow) continue;

      ['email', 'username'].forEach(function (field) {
        var column = headers.indexOf(field);

        if (
          column >= 0 &&
          String(
            values[row][column] || ''
          ).trim().toLowerCase() === target
        ) {
          throw new Error(
            'That email or username is also used by another account. Choose a unique value, or ask your admin to resolve shared email records.'
          );
        }
      });
    }
  });
}

/* ================= LINKED EMAIL REFERENCES ================= */

function crmProfileEmailChanges_(oldEmail, newEmail) {
  var ss = getSpreadsheet();
  var changes = [];

  function same(value) {
    return String(
      value || ''
    ).trim().toLowerCase() === oldEmail;
  }

  function columnChanges(sheetName, fields) {
    var sheet = ss.getSheetByName(sheetName);

    if (!sheet || sheet.getLastRow() < 2) return;

    var rows = sheet.getDataRange().getValues();

    var headers = rows[0].map(function (value) {
      return String(value).trim().toLowerCase();
    });

    fields.forEach(function (field) {
      var column = headers.indexOf(field.toLowerCase());

      if (column < 0) return;

      for (var i = 1; i < rows.length; i++) {
        if (same(rows[i][column])) {
          changes.push({
            range: sheet.getRange(i + 1, column + 1),
            before: rows[i][column],
            after: newEmail
          });
        }
      }
    });
  }

  columnChanges(
    typeof CALENDAR_SHEET_ === 'undefined'
      ? 'Agent_Calendar_Notes'
      : CALENDAR_SHEET_,
    ['agentEmail']
  );

  columnChanges(
    typeof EC_SHEET_CAMPAIGNS_ === 'undefined'
      ? 'Email Campaigns'
      : EC_SHEET_CAMPAIGNS_,
    ['Created By']
  );

  columnChanges(
    typeof LEAD_TRANSFER_REQUEST_SHEET_ === 'undefined'
      ? 'Lead_Transfer_Requests'
      : LEAD_TRANSFER_REQUEST_SHEET_,
    ['requesterEmail', 'destinationEmail']
  );

  columnChanges(
    typeof SHEET_AGENTS === 'undefined'
      ? 'Agents'
      : SHEET_AGENTS,
    ['email']
  );

  var postSheet = ss.getSheetByName(
    typeof POST_LOG_SHEET_ === 'undefined'
      ? 'Facebook_Post_Log'
      : POST_LOG_SHEET_
  );

  if (postSheet && postSheet.getLastRow() > 1) {
    var jobs = postSheet.getRange(
      2,
      1,
      postSheet.getLastRow() - 1,
      1
    ).getValues();

    jobs.forEach(function (row, i) {
      var job;

      try {
        job = JSON.parse(row[0]);
      } catch (e) {
        return;
      }

      if (job && same(job.email)) {
        job.email = newEmail;

        changes.push({
          range: postSheet.getRange(i + 2, 1),
          before: row[0],
          after: JSON.stringify(job)
        });
      }
    });
  }

  var store = PropertiesService.getScriptProperties();
  var props = store.getProperties();

  var prefix = typeof POST_PAGE_PREFIX_ === 'undefined'
    ? 'facebook-page:'
    : POST_PAGE_PREFIX_;

  Object.keys(props).forEach(function (key) {
    if (key.indexOf(prefix) !== 0) return;

    var page;

    try {
      page = JSON.parse(props[key]);
    } catch (e) {
      return;
    }

    if (
      !page ||
      !Array.isArray(page.agentEmails) ||
      !page.agentEmails.some(same)
    ) {
      return;
    }

    page.agentEmails = page.agentEmails.map(
      function (email) {
        return same(email) ? newEmail : email;
      }
    );

    changes.push({
      store: store,
      property: key,
      before: props[key],
      after: JSON.stringify(page)
    });
  });

  return changes;
}

/* ================= PROFILE / COVER PHOTOS ================= */
// All profile and cover photos are saved in this exact Google Drive folder.
var CRM_PROFILE_PHOTO_FOLDER_ID_ = '1f8zZXbBoFDVDKRRiGZ9q5QYnkr_BYgLB';
var CRM_PHOTO_MAX_BYTES_ = { avatar: 300 * 1024, cover: 900 * 1024 };

function crmPhotoKey_(account) {
  var idCol = account.headers.indexOf('id');
  var id = String((idCol >= 0 && account.row[idCol]) || account.rowNum);
  return 'profile-photo:' + account.role + ':' + id;
}

function crmPhotoFolder_() {
  return DriveApp.getFolderById(CRM_PROFILE_PHOTO_FOLDER_ID_);
}

function crmPhotoRead_(fileId) {
  if (!fileId) return '';
  try {
    var bytes = DriveApp.getFileById(fileId).getBlob().getBytes();
    return 'data:image/jpeg;base64,' + Utilities.base64Encode(bytes);
  } catch (e) { return ''; }
}

function crmGetMyPhotos(token) {
  try {
    var account = crmProfileAccount_(token);
    var raw = PropertiesService.getScriptProperties().getProperty(crmPhotoKey_(account));
    var meta = raw ? JSON.parse(raw) : {};
    return { ok: true, avatar: crmPhotoRead_(meta.avatar), cover: crmPhotoRead_(meta.cover) };
  } catch (e) { return { ok: false, error: e.message }; }
}

function crmSaveMyPhoto(token, kind, dataUrl) {
  try {
    if (kind !== 'avatar' && kind !== 'cover') throw new Error('Invalid photo type.');
    dataUrl = String(dataUrl || '');
    var m = dataUrl.match(/^data:image\/jpeg;base64,([A-Za-z0-9+\/]+={0,2})$/);
    if (!m) throw new Error('Choose a JPG, PNG or WebP image.');
    var bytes = Utilities.base64Decode(m[1]);
    if (bytes.length < 4 || (bytes[0] & 255) !== 255 || (bytes[1] & 255) !== 216 || (bytes[2] & 255) !== 255) {
      throw new Error('Invalid image content. Choose another photo.');
    }
    if (bytes.length > CRM_PHOTO_MAX_BYTES_[kind]) throw new Error('That photo is too large after optimization. Choose a smaller image.');

    var account = crmProfileAccount_(token), key = crmPhotoKey_(account);
    var props = PropertiesService.getScriptProperties();
    var meta = props.getProperty(key) ? JSON.parse(props.getProperty(key)) : {};
    var oldId = meta[kind];

    var file = crmPhotoFolder_().createFile(
      Utilities.newBlob(bytes, 'image/jpeg', kind + '-' + key.replace(/[^A-Za-z0-9_-]/g, '_') + '.jpg'));
    meta[kind] = file.getId();
    props.setProperty(key, JSON.stringify(meta));
    if (oldId) { try { DriveApp.getFileById(oldId).setTrashed(true); } catch (ignore) {} }

    return { ok: true, photo: dataUrl };
  } catch (e) { return { ok: false, error: e.message }; }
}

function crmRemoveMyPhoto(token, kind) {
  try {
    if (kind !== 'avatar' && kind !== 'cover') throw new Error('Invalid photo type.');
    var account = crmProfileAccount_(token), key = crmPhotoKey_(account);
    var props = PropertiesService.getScriptProperties();
    var meta = props.getProperty(key) ? JSON.parse(props.getProperty(key)) : {};
    var oldId = meta[kind];
    delete meta[kind];
    props.setProperty(key, JSON.stringify(meta));
    if (oldId) { try { DriveApp.getFileById(oldId).setTrashed(true); } catch (ignore) {} }
    return { ok: true };
  } catch (e) { return { ok: false, error: e.message }; }
}
