const functions = require('firebase-functions');
const admin = require('firebase-admin');

admin.initializeApp();
const firestore = admin.firestore();

exports.sendClassSchedule = functions.https.onCall(async (data, context) => {
  const { token, email, classTime, classTitle, studentName, scheduleId, note } = data || {};

  if (!classTime) {
    throw new functions.https.HttpsError('invalid-argument', 'Missing required field: classTime');
  }

  if (!token && !email) {
    throw new functions.https.HttpsError('invalid-argument', 'Missing required field: token or email');
  }

  let targetToken = token;
  if (!targetToken && email) {
    try {
      const doc = await firestore.collection('userTokens').doc(email.toLowerCase()).get();
      if (!doc.exists || !doc.data().token) {
        throw new functions.https.HttpsError('not-found', 'No FCM token found for the provided email');
      }
      targetToken = doc.data().token;
    } catch (error) {
      if (error instanceof functions.https.HttpsError) {
        throw error;
      }
      console.error('Firestore token lookup failed:', error);
      throw new functions.https.HttpsError('internal', 'Failed to lookup token by email', error.message);
    }
  }

  if (!targetToken) {
    throw new functions.https.HttpsError('not-found', 'FCM token not available');
  }

  const title = classTitle || 'Class Schedule Update';
  let body = `Your class is scheduled at ${classTime}`;
  if (studentName) body += ` for ${studentName}`;
  if (note) body += `. ${note}`;
  body += '.';

  const message = {
    token: targetToken,
    notification: {
      title,
      body,
      sound: 'default'
    },
    data: {
      classTime: String(classTime),
      classTitle: classTitle || '',
      studentName: studentName || '',
      scheduleId: scheduleId || '',
      note: note || ''
    },
    android: {
      priority: 'high'
    },
    apns: {
      headers: {
        'apns-priority': '10'
      }
    }
  };

  try {
    const response = await admin.messaging().send(message);
    return { success: true, messageId: response };
  } catch (error) {
    console.error('FCM send failed:', error);
    throw new functions.https.HttpsError('internal', 'Failed to send FCM message', error.message || error);
  }
});
