import express from 'express';
const app = express();
import cors from 'cors';
import bodyParser from 'body-parser';
import Database from 'better-sqlite3';
const db = new Database('test.db');
import { v4 as uuidv4 } from 'uuid';
import cookieParser from 'cookie-parser';
import { createServer } from "http";
import { Server } from "socket.io";
import bcrypt from 'bcrypt';
import { platform } from 'os';
import responseTime from 'response-time';

db.pragma('journal_mode = WAL');

const httpServer = createServer(app)
const io = new Server(httpServer, {
  cors: {
    origin: ["http://localhost:5173", "http://192.168.68.100:5173", "https://kvisser.santtu.uk", "https://kysely.santtu.uk", "http://100.76.139.104:5173"],
    credentials: true
  }
});

app.use(responseTime((req, res, time) => { 
  console.log(`${req.method} ${req.originalUrl} ${res.statusCode} - ${time.toFixed(2)} ms`)
}));

function setInactivePlayers(room) {
  let inactivePlayerSocIds = [];
  for(let player of getPlayers.iterate(room, "host")) {
    let pSocId = player.socket_id
    //console.log(pSocId)
    let connected = io.sockets.adapter.sids.has(pSocId);
    //console.log(connected)
    if (!connected) {
      inactivePlayerSocIds.push(pSocId)
    }
  }
  for (let i = 0; i < inactivePlayerSocIds.length; i++) {
    //console.log("marked inactive: " + inactivePlayerSocIds[i])
    markPlayerInactive.run(inactivePlayerSocIds[i]);
  }
  let playerCount = getPlayerCount.all(room);
  //console.log(playerCount)

  io.to(room).emit("playerCount", playerCount[0]['COUNT(*)'])
  sendPlayersToHost(room);
};

function sendPlayersToHost(room) {
  let players = getPlayers.all(room, "host")
  //console.log("hostRoom " + room)
  //console.log("players" + players)
  //console.log("allPlayers")
  for (let player of getAllPlayers.iterate()) {
    //console.log(player)
  }
  let sanitizedPlayers = []
  for (let i = 0; i < players?.length; i++) {
    sanitizedPlayers.push({"name": players[i]?.name})
  }
  io.to(room + "host").emit("updatePlayers", sanitizedPlayers);
}

function calculateReadingTimeMs(string) {
  if (!string) {
    return 0;
  }
  let stringifiedString = String(string);
   let wordsPerMinute = 100;
   let spaces = 0;
   for (let i = 0; i < stringifiedString.length; i++) {
     if (stringifiedString[i] === ' ') {
       spaces++;
     }
   }
   let readingTimeSeconds = (spaces / wordsPerMinute) * 60;
   let roundedDownReadingTimeSeconds = Math.ceil(readingTimeSeconds);
   let readingTimeMilliseconds = roundedDownReadingTimeSeconds * 1000;
    return readingTimeMilliseconds;
}

io.on("connection", (socket) => {
  //console.log("connect");
  socket.on("joinRoom", (room, uuid) => {
    if (!room) return;
    if (!uuid) return;
    //console.log("joinRoom: " + room)
    socket.join(room);
    updateSocket.run(socket.id, 1, uuid, room)

    setInactivePlayers(room);
    //console.log("room joined " +  room)
  });
  socket.on("joinRoomAsHost", (roomCode, uuid) => {
    if (!roomCode) return;
    if (!uuid) return;
    socket.join(roomCode + "host")
    updateSocket.run(socket.id, 1, uuid, roomCode)
    reactivateGame.run(roomCode)
    sendPlayersToHost(roomCode);
    
  })
  socket.on("nextQuestion", (roomCode, uuid) => {
    console.log("nextQuestion: " + roomCode)
    setInactivePlayers(roomCode)
    let host = getHostUuid.get(roomCode);
    let questionCount = getQuestionCountByRoomCode.all((roomCode))
    let gameState = getGameState.get(roomCode)
    let game = gameCheck.all(roomCode)
    let questionType = getQuestionType.get(game[0]?.quiz_id, (Math.floor(gameState?.state / 2) + 1))
    let question = getQuestion.get(game[0]?.quiz_id, (Math.floor(gameState?.state / 2) + 1))
    if (host?.uuid == uuid) {
      if (gameState?.state < (questionCount[0]['COUNT(*)'] * 2)) {
        let readingTime = calculateReadingTimeMs(question?.title)
        let additionalTime = 3000;
        console.log(Date.now());
        let timeToBeSet = Date.now() + Number(readingTime) + Number(additionalTime);
        console.log("reading time: " + readingTime + "ms, additional time: " + additionalTime + "ms");
        console.log(timeToBeSet);
        updapteGameState.run(gameState?.state + 2, roomCode)
        addGameStateChange.run(roomCode, gameState?.state + 2, timeToBeSet);
        io.to(roomCode).to(roomCode + "host").emit("nextQuestionSwap", (questionType?.type));
      }
    }
  });
  socket.on("nextQuestionFromLeaderboard", (roomCode, uuid) => {
    console.log("nextQuestionFromLeaderboard: " + roomCode)
    socket.join(roomCode + "host");
    updateSocket.run(socket.id, 1, uuid, roomCode);
    let host = getHostUuid.get(roomCode);
    let questionCount = getQuestionCountByRoomCode.all((roomCode))[0]['COUNT(*)'] * 2
    let gameState = getGameState.get(roomCode)
    let questionType = getQuestionTypeByRoomCodeAndOrder.get(roomCode, (Math.floor(gameState?.state / 2) + 1))
    let question = getQuestionByRoomCodeAndOrder.get(roomCode, (Math.floor(gameState?.state / 2) + 1))
    if (host?.uuid == uuid) {
      if (gameState?.state < questionCount) {
        updapteGameState.run(gameState?.state + 2, roomCode)
        console.log("nextQuestionFromLeaderboard: " + roomCode + " state: " + gameState?.state + " questionType: " + questionType?.type + " questionTitle: " + questionType?.title)
        let readingTime = calculateReadingTimeMs(question?.title)
        let additionalTime = 3000;
        console.log(Date.now())
        let timeToBeSet = Date.now() + Number(readingTime) + Number(additionalTime);
        console.log("reading time: " + readingTime + "ms, additional time: " + additionalTime + "ms")
        console.log(timeToBeSet)
        addGameStateChange.run(roomCode, gameState?.state + 2, timeToBeSet);
        io.to(roomCode).to(roomCode + "host").emit("nextQuestionSwap", (questionType?.type));
      }
    }
  });
  socket.on("disconnect", () => {
    let player = getPlayerBySocket.all(socket.id)
    if (player[0] != undefined) {
      let room = player[0]?.game_code
      setInactivePlayers(room);
      if (player[0]?.role == "host") {
        setTimeout(() => {
          let host = getHostUuid.get(room);
          let hostStillConnected = host?.socket_id != undefined
            && io.sockets.adapter.sids.has(host.socket_id);
          if (!hostStillConnected) {
            gameInactive.run(room);
          }
        }, 5000);
      }
    }
  });
  socket.on("skipQuestion", (roomCode, uuid) => {
    let host = getHostUuid.get(roomCode);
    let questionCount = getQuestionCountByRoomCode.all((roomCode))[0]['COUNT(*)'] * 2
    let gameState = getGameState.get(roomCode);
    let questionType = getQuestionTypeByRoomCodeAndOrder.get(roomCode, (Math.floor(gameState?.state / 2) + 1))
    let question = getQuestionByRoomCodeAndOrder.get(roomCode, (Math.floor(gameState?.state / 2) + 1))
    if (host?.uuid == uuid) {
      if (gameState?.state < questionCount) {
        updapteGameState.run(gameState?.state + 2, roomCode)
        let readingTime = calculateReadingTimeMs(question?.title);
        let additionalTime = 3000;
        console.log(Date.now());
        let timeToBeSet = Date.now() + Number(readingTime) + additionalTime;
        console.log(timeToBeSet);
        addGameStateChange.run(roomCode, gameState?.state + 2, timeToBeSet);
        io.to(roomCode).to(roomCode + "host").emit("skipQuestion", (questionType?.type));
      } else {
        io.to(roomCode + "host").to(roomCode).emit(" goToFinalResults");
      }
    }
  });
  socket.on("finalLeaderboardClick", (roomCode, uuid) => {
    console.log("finalLeaderboardClick")
    let host = getHostUuid.get(roomCode);
    console.log(host?.uuid + " " + uuid)
    if (host?.uuid == uuid) {
      console.log("approved")
      io.to(roomCode + "host").to(roomCode).emit("goToFinalResults");
    }
  });
  socket.on("testHandshake", (roomCode, uuid) => {
    let host = getHostUuid.get(roomCode);
    if (host?.uuid == uuid) {
      io.to(roomCode + "host").emit("handshakeSuccess", (roomCode, uuid));
    } else {
      io.emit("handshakeSuccess", (roomCode, uuid));
    }

  });
});


const corsOptions = {
    origin: ["http://localhost:5173", "http://192.168.68.100:5173", "https://kvisser.santtu.uk", "https://kysely.santtu.uk", "http://100.76.139.104:5173"],
    credentials: true
}

app.use(cors(corsOptions))
app.use(bodyParser.json());
app.use(cookieParser())

db.exec(` 
  CREATE TABLE IF NOT EXISTS quizzes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    public_uuid TEXT,
    user_id INTEGER,
    play_count INTEGER,
    time_created INTEGER,
    title TEXT,
    img_link TEXT,
    language TEXT,
    private INTEGER,
    last_edited INTEGER
  );
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS games (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    quiz_id INTEGER,
    user_id INTEGER,
    room_code TEXT,
    capacity INTEGER,
    time_started INTEGER,
    state INTEGER,
    active INTEGER,
    public_uuid TEXT
  );
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS game_players (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_code INTEGER,
    game_id INTEGER,
    time_joined INTEGER,
    user_id INTEGER,
    uuid TEXT,
    name TEXT,
    score INTEGER,
    socket_id TEXT,
    connected INTEGER,
    game_uuid TEXT,
    role TEXT
  );
`); 

db.exec(`
  CREATE TABLE IF NOT EXISTS quiz_questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    quiz_id INTEGER,
    type TEXT,
    order_number INTEGER,
    img_link TEXT,
    score_value INTEGER,
    time_given INTEGER,
    title TEXT,
    randomize_order INTEGER
  );
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    public_uuid TEXT,
    name TEXT,
    password TEXT
  );
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    token TEXT,
    expiry INTEGER
  );
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS answer_options (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    question_id INTEGER,
    answer TEXT,
    order_number INTEGER,
    is_correct INTEGER
  );
`);

// is_correct 2 means late answer, 1 means correct, 0 means incorrect
db.exec(`
  CREATE TABLE IF NOT EXISTS game_answers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_code TEXT,
    question_id INTEGER,
    player_uuid TEXT,
    answer TEXT,
    answer_time INTEGER,
    game_uuid TEXT,
    is_correct INTEGER,
    points_given INTEGER
  );
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS game_state_changes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_code TEXT,
    state INTEGER,
    time_changed INTEGER
  );
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS quiz_plays (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    quiz_id INTEGER,
    user_id INTEGER,
    room_code TEXT,
    time_played INTEGER
  );
`);



const quizInsert = db.prepare('INSERT INTO quizzes (user_id, public_uuid, play_count, time_created, title, img_link, language, private) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
const realQuizDelete = db.prepare('DELETE FROM quizzes WHERE id = ?');
const quizDelete = db.prepare('DELETE FROM quizzes WHERE user_id = -1')
const quizGetById = db.prepare('SELECT * FROM quizzes WHERE id = ? LIMIT 1');
const quizGetByUuid = db.prepare('SELECT * FROM quizzes WHERE public_uuid = ? LIMIT 1');
const getQuizByWordInTitle = db.prepare('SELECT * FROM quizzes WHERE title LIKE ? AND private = 0 LIMIT 50');
const getQuizzesByUserId = db.prepare('SELECT * FROM quizzes WHERE user_id = ? ORDER BY last_edited DESC, time_created DESC');
const getPublicQuizzesByUserId = db.prepare('SELECT * FROM quizzes WHERE user_id = ? AND private = 0');
const getPublicQuizCountByUserId = db.prepare('SELECT COUNT(*) FROM quizzes WHERE user_id = ? AND private = 0');
const getUserQuizCountIncludingPrivate = db.prepare('SELECT COUNT(*) FROM quizzes WHERE user_id = ?');
const updateQuizPrivacy = db.prepare('UPDATE quizzes SET private = ? WHERE id = ?');
const updateQuizLanguage = db.prepare('UPDATE quizzes SET language = ? WHERE id = ?');
const updatePlayCount = db.prepare('UPDATE quizzes SET play_count = ? WHERE id = ?');
const updateQuizImgLink = db.prepare('UPDATE quizzes SET img_link = ? WHERE id = ?');
const updateQuizTitle = db.prepare('UPDATE quizzes SET title = ? WHERE id = ?');

const gameInsert = db.prepare('INSERT INTO games (user_id, room_code, capacity, active, state) VALUES (?, ?, ?, ?, ?)');
const gameDelete = db.prepare('DELETE FROM games WHERE user_id = -1');
const gameCheck = db.prepare('SELECT * FROM games WHERE room_code = ? AND active = 1 LIMIT 1');
const gameInactive = db.prepare('UPDATE games SET active = 0 WHERE room_code = ? AND active = 1');
const reactivateGame = db.prepare('UPDATE games SET active = 1 WHERE room_code = ?');
const getGameState = db.prepare('SELECT state FROM games WHERE room_code = ? LIMIT 1');
const updateQuizIdInGame = db.prepare('UPDATE games SET quiz_id = ? WHERE room_code = ? AND active = 1');
const updapteGameState = db.prepare('UPDATE games SET state = ? WHERE room_code = ? AND active = 1');
const getGamesByUserId = db.prepare('SELECT * FROM games WHERE user_id = ? ORDER BY time_started DESC');
const updateGameTime = db.prepare('UPDATE games SET time_started = ? WHERE room_code = ? AND active = 1');
const updateGameUuid = db.prepare('UPDATE games SET public_uuid = ? WHERE room_code = ? AND active = 1');
const getGameByUuid = db.prepare('SELECT * FROM games WHERE public_uuid = ? LIMIT 1');
const getGameByCode = db.prepare('SELECT * FROM games WHERE room_code = ? AND active = 1 LIMIT 1');
const getMostRecentGameByCodeNoActive = db.prepare('SELECT * FROM games WHERE room_code = ? ORDER BY time_started DESC LIMIT 1')

const playerInsert = db.prepare('INSERT INTO game_players (game_id, game_code, time_joined, user_id, uuid, name, score, game_uuid) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
const getPlayer = db.prepare('SELECT * FROM game_players WHERE uuid = ? ORDER BY time_joined DESC')
const getPlayerLimited = db.prepare('SELECT * FROM game_players WHERE uuid = ? ORDER BY time_joined DESC LIMIT 1')
const getPlayerBySocket = db.prepare('SELECT * FROM game_players WHERE socket_id = ? ORDER BY time_joined DESC LIMIT 1')
const deletePlayerBySocket = db.prepare('DELETE FROM game_players WHERE socket_id = ?')
const getPlayerCount = db.prepare('SELECT COUNT(*) FROM game_players WHERE game_code = ? AND connected = 1 AND role != \'host\'')
const getPlayers = db.prepare('SELECT * FROM game_players WHERE game_code = ? AND connected = 1 AND role != ? ORDER BY time_joined ASC')
const hostInsert = db.prepare('INSERT INTO game_players (game_id, game_code, time_joined, user_id, uuid, name, score, role, game_uuid) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
const getHostUuid = db.prepare('SELECT * FROM game_players WHERE game_code = ? AND role = \'host\' ORDER BY time_joined DESC LIMIT 1')
const setAsPlayerByUuid = db.prepare('UPDATE game_players SET role = ? WHERE uuid = ?')
const setAsPlayerByName = db.prepare('UPDATE game_players SET role = ? WHERE name = ?')
const updatePlayerScore = db.prepare('UPDATE game_players SET score = ? WHERE uuid = ?')
const getPlayersSortedScore = db.prepare('SELECT * FROM game_players WHERE game_code = ? AND connected = 1 AND role != \'host\' ORDER BY score DESC, time_joined ASC')
const getPlayersSortedScoreNoConnect = db.prepare('SELECT * FROM game_players WHERE game_code = ? AND role != \'host\' ORDER BY score DESC, time_joined ASC')
const getPlayersSortedScoreNoConnectStrictGameUUID = db.prepare('SELECT * FROM game_players WHERE game_uuid = ? AND role != \'host\' ORDER BY score DESC, time_joined ASC')
const getPlayersPlace = db.prepare('SELECT COUNT(*) FROM game_players WHERE game_code = ? AND connected = 1 AND role != \'host\' AND score > (SELECT score FROM game_players WHERE uuid = ? ORDER BY time_joined DESC LIMIT 1)')
const getPlayersLeaderboardAfter = db.prepare('SELECT * FROM game_players WHERE game_uuid = ? AND role != \'host\' ORDER BY score DESC, time_joined')

const markPlayerInactive = db.prepare('UPDATE game_players SET connected = 0 WHERE socket_id = ?')
const markPlayerInactiveInGame = db.prepare("UPDATE game_players SET connected = 0 WHERE uuid = ? AND game_id = ? AND role != 'host'")
const updateSocket = db.prepare('UPDATE game_players SET socket_id = ?, connected = ? WHERE id = (SELECT id FROM game_players WHERE uuid = ? AND game_code = ? ORDER BY time_joined DESC LIMIT 1)')

const questionInsert = db.prepare('INSERT INTO quiz_questions (quiz_id, type, order_number, img_link, score_value, time_given, title, randomize_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
const questionDelete = db.prepare('DELETE FROM quiz_questions WHERE id = ?');
const questionDeleteByQuiz = db.prepare('DELETE FROM quiz_questions WHERE quiz_id = ?');
const getQuestions = db.prepare('SELECT * FROM quiz_questions WHERE quiz_id = ? ORDER BY order_number ASC')
const getQuestion = db.prepare('SELECT * FROM quiz_questions WHERE quiz_id = ? AND order_number = ? LIMIT 1')
const getQuestionById = db.prepare('SELECT * FROM quiz_questions WHERE id = ? LIMIT 1')
const getQuestionCountByRoomCode = db.prepare('SELECT COUNT(*) FROM quiz_questions WHERE quiz_id = (SELECT quiz_id FROM games WHERE room_code = ? LIMIT 1)')
const getQuestionTypeByRoomCodeAndOrder = db.prepare('SELECT type FROM quiz_questions WHERE quiz_id = (SELECT quiz_id FROM games WHERE room_code = ? LIMIT 1) AND order_number = ? LIMIT 1')
const getQuestionType = db.prepare('SELECT type FROM quiz_questions WHERE quiz_id = ? AND order_number = ? LIMIT 1')
const getQuestionByRoomCodeAndOrder = db.prepare('SELECT * FROM quiz_questions WHERE quiz_id = (SELECT quiz_id FROM games WHERE room_code = ? LIMIT 1) AND order_number = ? LIMIT 1')
const updateQuestion = db.prepare('UPDATE quiz_questions SET title = ?, img_link = ?, score_value = ?, time_given = ?, randomize_order = ? WHERE id = ?');
const updateQuestionOrder = db.prepare('UPDATE quiz_questions SET order_number = ? WHERE id = ?');
const updateRandomizeTrueFalse = db.prepare('UPDATE quiz_questions SET randomize_order = ? WHERE id = ?');


const userInsert = db.prepare('INSERT INTO users (name, public_uuid, password) VALUES (?, ?, ?)');
const getUserByName = db.prepare('SELECT * FROM users WHERE name = ? LIMIT 1'); 
const tokenInsert = db.prepare('INSERT INTO sessions (user_id, token, expiry) VALUES (?, ?, ?)');
const getUserIdByToken = db.prepare('SELECT * FROM sessions WHERE token = ? LIMIT 1');
const updateUserPassword = db.prepare('UPDATE users SET password = ? WHERE id = ?');
const deleteSessionByToken = db.prepare('DELETE FROM sessions WHERE token = ?');
const getuserById = db.prepare('SELECT * FROM users WHERE id = ? LIMIT 1')
const getuserByPublicUuid = db.prepare('SELECT * FROM users WHERE public_uuid = ? LIMIT 1')
const updateUserName = db.prepare('UPDATE users SET name = ? WHERE id = ?');

const answerOptionInsert = db.prepare('INSERT INTO answer_options (question_id, answer, order_number, is_correct) VALUES (?, ?, ?, ?)');
const answerOptionInsertByQuizIdAndOrder = db.prepare('INSERT INTO answer_options (question_id, answer, order_number, is_correct) VALUES ((SELECT id FROM quiz_questions WHERE quiz_id = ? AND order_number = ? LIMIT 1), ?, ?, ?)');
const answerOptionDelete = db.prepare('DELETE FROM answer_options WHERE id = ?');
const answerOptionDeleteByQuestionId = db.prepare('DELETE FROM answer_options WHERE question_id = ?');
const getCorrectAnswerByQuestionId = db.prepare('SELECT * FROM answer_options WHERE question_id = ? AND is_correct = 1 LIMIT 1');
const getCorrectAnswersByQuestionId = db.prepare('SELECT * FROM answer_options WHERE question_id = ? AND is_correct = 1');
const getAnswerOptionsByQuestionId = db.prepare('SELECT * FROM answer_options WHERE question_id = ? ORDER BY order_number ASC');
const updatePointsGivenForAnswer = db.prepare('UPDATE game_answers SET points_given = ? WHERE game_code = ? AND player_uuid = ? AND question_id = ?');

const insertAnswerForPlayer = db.prepare('INSERT INTO game_answers (game_code, question_id, player_uuid, answer, is_correct, answer_time, game_uuid) VALUES (?, ?, ?, ?, ?, ?, ?)');
const hasAnswered = db.prepare('SELECT * FROM game_answers WHERE game_code = ? AND question_id = ? AND player_uuid = ? LIMIT 1');
const updateCorrectnessForPlayer = db.prepare('UPDATE game_answers SET is_correct = ? WHERE game_code = ? AND question_id = ? AND player_uuid = ?');
const getCorrectnessForPlayer = db.prepare('SELECT is_correct FROM game_answers WHERE game_code = ? AND question_id = ? AND player_uuid = ? LIMIT 1');
const isCorrectAnswer = db.prepare('SELECT is_correct FROM game_answers WHERE game_code = ? AND player_uuid = ? ORDER BY answer_time DESC LIMIT 1');
const getAnswerCountForQuestion = db.prepare('SELECT COUNT(*) FROM game_answers WHERE game_code = ? AND question_id = ?');
const getAnswersForQuestion = db.prepare('SELECT * FROM game_answers WHERE game_code = ? AND question_id = ?');
const getLatestCorrectnessForPlayer = db.prepare('SELECT is_correct FROM game_answers WHERE game_code = ? AND player_uuid = ? ORDER BY answer_time DESC LIMIT 1');
const getAnswersForGame = db.prepare('SELECT * FROM game_answers WHERE game_uuid = ? ORDER BY answer_time ASC');
const getAnswersForQuestionInGame = db.prepare('SELECT * FROM game_answers WHERE game_uuid = ? AND question_id = ? ORDER BY answer_time ASC');

const addGameStateChange = db.prepare('INSERT INTO game_state_changes (game_code, state, time_changed) VALUES (?, ?, ?)');
const getLatestGameStateChange = db.prepare('SELECT * FROM game_state_changes WHERE game_code = ? ORDER BY time_changed DESC LIMIT 1');

const insertPlayForQuiz = db.prepare('INSERT INTO quiz_plays (quiz_id, user_id, room_code, time_played) VALUES (?, ?, ?, ?)');
const getPlaysForQuiz = db.prepare('SELECT * FROM quiz_plays WHERE quiz_id = ? ORDER BY time_played DESC');
const getPlayCountForQuiz = db.prepare('SELECT COUNT(*) FROM quiz_plays WHERE quiz_id = ?');
const getPlayCountOfTheUsersQuizzes = db.prepare('SELECT COUNT(*) FROM quiz_plays WHERE quiz_id IN (SELECT id FROM quizzes WHERE user_id = ? AND private = 0)');

//debug   v
const getAllQuizzes = db.prepare('SELECT * FROM quizzes')
const getAllSessions = db.prepare('SELECT * FROM sessions')
const getAllPlayers = db.prepare('SELECT * FROM game_players')
const getAllAnswerOptions = db.prepare('SELECT * FROM answer_options')
const getAllGames = db.prepare('SELECT * FROM games')
const getMostRecentGame = db.prepare('SELECT * FROM games ORDER BY time_started DESC LIMIT 1')

//queries ^

let doesExampleQuizExist = getAllQuizzes.all();
if (doesExampleQuizExist.length < 1) {
  console.log("ran");
  let exampleQuizUuid = uuidv4();
  quizInsert.run(-1, uuidv4(), 0, Date.now(), "Secret example quiz!", "https://placehold.co/800x400", "english", 1);
  quizInsert.run(-1, exampleQuizUuid, 0, Date.now(), "Hostable Example quiz!", "https://placehold.co/600x400", "english", 0);
  quizInsert.run(-1, uuidv4(), 0, Date.now(), "Empty placeholder quiz 1", "https://placehold.co/600x400", "english", 0);
  quizInsert.run(-1, uuidv4(), 0, Date.now(), "Empty placeholder quiz 2", "https://placehold.co/600x400", "english", 0);
  quizInsert.run(-1, uuidv4(), 0, Date.now(), "Empty placeholder quiz 3", "https://placehold.co/600x400", "english", 0);
  quizInsert.run(-1, uuidv4(), 0, Date.now(), "Empty placeholder quiz 4", "https://placehold.co/600x400", "english", 0);
  quizInsert.run(-1, uuidv4(), 0, Date.now(), "Empty placeholder quiz 5", "https://placehold.co/600x400", "english", 0);
  quizInsert.run(-1, uuidv4(), 0, Date.now(), "Empty placeholder quiz 6", "https://placehold.co/600x400", "english", 0);
  quizInsert.run(-1, uuidv4(), 0, Date.now(), "Empty placeholder quiz 7", "https://placehold.co/600x400", "english", 0);
  let publicQuiz = quizGetByUuid.all(exampleQuizUuid);
  questionInsert.run(publicQuiz[0]?.id, "multipleChoice", 1, "https://placehold.co/600x400", 1000, 30, "Question 1 (answer 1 is always the correct one)", 0);
  questionInsert.run(publicQuiz[0]?.id, "multipleChoice", 2, "https://placehold.co/600x400", 1000, 30, "Question 2 (randomized answer order)", 1);
  questionInsert.run(publicQuiz[0]?.id, "multipleChoice", 3, "https://placehold.co/600x400", 1000, 30, "Question 3", 0);
  questionInsert.run(publicQuiz[0]?.id, "multipleChoice", 4, "https://placehold.co/600x400", 1000, 30, "Question 4 (randomized answer order)", 1);
  questionInsert.run(publicQuiz[0]?.id, "multipleChoice", 5, "https://placehold.co/600x400", 1000, 30, "Question 5", 0);
  questionInsert.run(publicQuiz[0]?.id, "multipleChoice", 6, "https://placehold.co/600x400", 1000, 30, "Question 6 (randomized answer order)", 1);
  questionInsert.run(publicQuiz[0]?.id, "multipleChoice", 7, "https://placehold.co/600x400", 1000, 30, "Question 7", 0);
  questionInsert.run(publicQuiz[0]?.id, "multipleChoice", 8, "https://placehold.co/600x400", 1000, 30, "Question 8 (randomized answer order)", 1);
  questionInsert.run(publicQuiz[0]?.id, "multipleChoice", 9, "https://placehold.co/600x400", 1000, 30, "Question 9", 0);
  questionInsert.run(publicQuiz[0]?.id, "multipleChoice", 10, "https://placehold.co/600x400", 1000, 30, "Question 10 (randomized answer order)", 1);

  for (let i = 1; i <= 10; i++) {
    answerOptionInsertByQuizIdAndOrder.run(publicQuiz[0]?.id, i, "Answer 1", 1, 1);
    answerOptionInsertByQuizIdAndOrder.run(publicQuiz[0]?.id, i, "Answer 2", 2, 0);
    answerOptionInsertByQuizIdAndOrder.run(publicQuiz[0]?.id, i, "Answer 3", 3, 0);
    answerOptionInsertByQuizIdAndOrder.run(publicQuiz[0]?.id, i, "Answer 4", 4, 0);
  }
}

const saltRounds = 10;

//auth
function checkQuizAccess(req, res, next) {
  let quizUuid = req.params.uuid || req.params.quizUuid;
  let quiz = quizGetByUuid.all(quizUuid);

  if (quiz.length === 0) {
    return res.sendStatus(404);
  }
  //console.log(quiz[0].private)
  if (quiz[0]?.private == 0) {
    return next();
  }

  let token = req?.cookies?.sessionToken
  //console.log(token)
  if (token === null  || token === undefined) {
    return res.sendStatus(404);
  }
  let user = getUserIdByToken.all(token);
  if (user.expiry < Date.now()) {
    return res.sendStatus(404);
  }
  let userId = user[0]?.user_id
  if (userId === null || userId === undefined) {
    return res.sendStatus(404);
  }
  //console.log(quiz[0]?.user_id)
  //console.log(userId)
  if(quiz[0]?.user_id == userId) {
    return next();
  } else {
    return res.sendStatus(404)
  }

}

function checkAccountAccess(req, res, next) {
  let token = req?.cookies?.sessionToken
  if (token === null  || token === undefined) {
    console.log("no token")
    return res.sendStatus(401);
  }
  let userThatRequested = getUserIdByToken.all(token);
  if (userThatRequested[0] === undefined) {
    console.log("invalid token")
    return res.sendStatus(401);
  }
  console.log("userThatRequested: " + JSON.stringify(userThatRequested[0].user_id))
  if (userThatRequested[0].expiry < Date.now()) {
    console.log("token expired")
    return res.sendStatus(401);
  }
  let userIdOfRequester = userThatRequested[0]?.user_id
  if (userIdOfRequester === null || userIdOfRequester === undefined) {
    console.log("no userIdOfRequester")
    return res.sendStatus(401);
  }
  let requestedAccountUuid = req.params?.uuid
  let requestersAccount = getuserById.get(userIdOfRequester);
  console.log("requestersAccount uuid: " + requestersAccount?.public_uuid)
  console.log("requestedAccountUuid: " + requestedAccountUuid)
  if (requestersAccount?.public_uuid !== requestedAccountUuid) {
    return res.sendStatus(401);
  }
  return next();
}

function checkAccountAccessForCreation(req, res, next) {
  let token = req?.cookies?.sessionToken
  if (token === null  || token === undefined) {
    console.log("no token")
    return res.sendStatus(401);
  }
  let userThatRequested = getUserIdByToken.all(token);
  if (userThatRequested[0] === undefined) {
    console.log("invalid token")
    return res.sendStatus(401);
  }
  console.log("userThatRequested: " + JSON.stringify(userThatRequested[0].user_id))
  if (userThatRequested[0].expiry < Date.now()) {
    console.log("token expired")
    return res.sendStatus(401);
  }
  let userIdOfRequester = userThatRequested[0]?.user_id
  if (userIdOfRequester === null || userIdOfRequester === undefined) {
    console.log("no userIdOfRequester")
    return res.sendStatus(401);
  }
  return next();
}

function checkQuizAccessForEdit(req, res, next) {
  let token = req?.cookies?.sessionToken
  if (token === null || token === undefined) {
    console.log("no token")
    return res.sendStatus(401);
  }
  let userThatRequested = getUserIdByToken.all(token);
  if (userThatRequested[0] === undefined) {
    console.log("invalid token")
    return res.sendStatus(401);
  }
  let quizUuid = req.params.uuid;
  if (quizUuid == undefined) quizUuid = req.params.quizUuid;
  let quiz = quizGetByUuid.all(quizUuid);
  if (quiz.length === 0) {
    return res.sendStatus(404);
  }
  if (quiz[0].user_id !== userThatRequested[0].user_id) {
    return res.sendStatus(401);
  }
  return next();
}

function checkWasHost(req, res, next) {
  let token = req?.cookies?.sessionToken
  if (token === null || token === undefined) {
    console.log("no token")
    return res.sendStatus(401);
  }
  let sessionThatRequested = getUserIdByToken.all(token);
  if (sessionThatRequested[0] === undefined) {
    console.log("invalid token")
    return res.sendStatus(401);
  }
  let userThatRequested = getuserById.get(sessionThatRequested[0].user_id);
  if (userThatRequested == undefined) {
    console.log("invalid user")
    return res.sendStatus(401);
  }
  let gameUuid = req.params.gameUuid;
  if (gameUuid === undefined) {
    return res.sendStatus(400);
  }
  let game = getGameByUuid.all(gameUuid);
  if (game.length === 0) {
    return res.sendStatus(404);
  }
  if (game[0].user_id !== userThatRequested?.public_uuid) {
    console.log("user is not the host of this game")
    console.log("game[0].user_id: " + game[0].user_id)
    console.log("userThatRequested[0]: " + JSON.stringify(userThatRequested))
    console.log("userThatRequested[0].public_uuid: " + userThatRequested?.public_uuid)
    return res.sendStatus(401);
  }
  return next();
}

app.put('/v1/register', async (req, res) => {
  let user = getUserByName.get(req.body?.name);
  if (user?.id != undefined) {
    res.status(401)
    return res.json(
      {
        error: "Username is taken"
      }
    )
  }
  let name = req.body?.name;
  let password = req.body?.password; 
  bcrypt.hash(password, saltRounds, function(err, hash) {
    if (err) {
      res.sendStatus(500)
    } else {
      userInsert.run(name, uuidv4(), hash);
      let newUser = getUserByName.get(name);
      let token = uuidv4();
      //console.log(token)
      let expiry = Date.now() + 3600000 * 24 * 7; // 1 week
      tokenInsert.run(newUser?.id, token, expiry);
      res.cookie('sessionToken', token, { maxAge: (3600000 * 24 * 7), httpOnly: true })
      res.sendStatus(200)
    }
  });
}); 

app.put('/v1/login', (req, res) => {
  //console.log("login received")
  let name = req.body?.name;
  let password = req.body?.password; 
  //console.log(name)
  //console.log(password)
  let user = getUserByName.get(name);
  //console.log(user)
  bcrypt.compare(password, user?.password, function(err, result) {
    if (result) {
        //console.log("s login")
        let token = uuidv4();
        //console.log(token)
        let expiry = Date.now() + 3600000 * 24 * 7; // 1 week
        tokenInsert.run(user?.id, token, expiry);
        res.cookie('sessionToken', token, { maxAge: (3600000 * 24 * 7), httpOnly: true })
        res.sendStatus(200)
    }
    else if (!result) {
        res.status(404)
        res.json(
          {
            error: "Wrong username or password"
          }
        )
      }
    else if (err) {
      res.status(500)
      res.json(
        {
          error: "A server error occured"
        }
      )
    }
  });
});

app.put('/v1/changepassword', (req, res) => {
  let name = req.body?.name;
  let password = req.body?.password;
  let newPassword = req.body?.newPassword;
  let user = getUserByName.get(name);
  if (user?.id == undefined) {
    res.status(401)
    return res.json(
      {
        error: "Wrong username or password"
      }
    )
  }
  bcrypt.compare(password, user?.password, function(err, result) {
    if (result) {
      bcrypt.hash(newPassword, saltRounds, function(err, hash) {
        if (err) {
          res.status(500)
          return res.json(
            {
              error: "A server error occured"
            }
          )
        } else {
          // new Session copypaste
          updateUserPassword.run(hash, user?.id);
          let token = uuidv4();
          //console.log(token)
          let expiry = Date.now() + 3600000 * 24 * 7; // 1 week
          tokenInsert.run(user?.id, token, expiry);
          res.cookie('sessionToken', token, { maxAge: (3600000 * 24 * 7), httpOnly: true })
          return res.sendStatus(200)
        }
      });
    }
    else if (!result) {
        res.status(401)
        return res.json(
          {
            error: "Wrong username or password"
          }
        )
    }
    else if (err) {
      res.status(500)
      return res.json(
        {
          error: "A server error occured"
        }
      )
    }
    else {
      res.status(500)
      return res.json(
        {
          error: "A server error occured"
        }
      )
    }
  });
});    

app.get('/v1/loginstatus', (req, res) => {
  let token = req?.cookies?.sessionToken
  //console.log(token)
  if (token == undefined || token == null) {
    res.status(401)
    return res.json(
      {
        msg: "Log in"
      }
    )
  }
  let exists = getUserIdByToken.all(token)
  if (exists[0]?.id != undefined && exists[0]?.expiry > Date.now()) {
    res.status(200)
    //console.log("User is logged in")
    let uuid = getuserById.get(exists[0]?.user_id)?.public_uuid
    console.log("User is logged in: " + uuid)
    return res.json(
      {
        msg: "Log out",
        uuid: uuid
      }
    )
  } else {
    res.status(401)
    return res.json(
      {
        msg: "Log in",
       
      }
    )
  }
});

app.put('/v1/logout', (req, res) => {
  let token = req?.cookies?.sessionToken
  if (token == undefined || token == null) {
    res.status(401)
    return res.json(
      {
        error: "Not logged in"
      }
    )
  }
  let user = getUserIdByToken.all(token)
  if (user[0]?.id == undefined) {
    res.status(401)
    return res.json(
      {
        error: "Not logged in"
      }
    )
  }
  deleteSessionByToken.run(token);
  res.clearCookie('sessionToken');
  res.sendStatus(200)
});

//main
app.get('/v1/mostPlayed', (req, res) => { 
  console.log("mostPlayed")
  const getMostPlayed = db.prepare('SELECT * FROM quizzes WHERE private != 1 ORDER BY play_count DESC LIMIT 50');
  let quizzes = getMostPlayed.all();
  let sanitizedMostPlayed = []
  for (let i = 0; i < quizzes.length; i++) {
    let quiz = quizzes[i];
    sanitizedMostPlayed.push({"title": quiz.title, "img_link": quiz.img_link, "uuid": quiz.public_uuid, "play_count": quiz.play_count, "language": quiz.language})
  }
  res.send(sanitizedMostPlayed)
});

app.put('/v1/joinRoom', async (req, res) => {
  let caseUpperCode = req?.body?.code?.toLowerCase();
  console.log("joinRoom " + caseUpperCode + " " + req?.body?.name)
  if (caseUpperCode != null && req.body.name != null && caseUpperCode != "" && req.body.name != "") {
    if (req?.body?.name?.length > 30) {
      return res.sendStatus(422);
    }
    for (let pastRow of getPlayer.all(req?.cookies?.playerUuid)) {
      if (pastRow?.game_code == caseUpperCode) continue;
      let pastGame = gameCheck.all(pastRow?.game_code);
      if (pastGame[0]?.active == 1) {
        console.log("player " + req?.cookies?.playerUuid + " left active room " + pastRow?.game_code + " for " + caseUpperCode);
        markPlayerInactiveInGame.run(req?.cookies?.playerUuid, pastRow?.game_id);
        io.to(pastRow?.game_code).emit("playerCount", getPlayerCount.all(pastRow?.game_code)[0]['COUNT(*)']);
        sendPlayersToHost(pastRow?.game_code);
      }
    }
    



    
    let gameExists = gameCheck.all(caseUpperCode);
    if (gameExists[0]?.active != undefined && gameExists[0]?.active != 0) {
      let gameId = gameExists[0].id;
      let uuid = null;
      if (req.cookies.playerUuid == null) {
        uuid = uuidv4();
        res.cookie('playerUuid', uuid, { maxAge: (3600000), httpOnly: true })
      }  else {
        
        uuid = req.cookies.playerUuid

      }
      let alreadyInThisGame = getPlayer.all(uuid).some((row) => row?.game_id == gameId && row?.role != "host");
      if (alreadyInThisGame !== true) {
        let playerId = 0;
        let token = req?.cookies?.sessionToken
        if (token != null && token != undefined) {
          let user = getUserIdByToken.all(token);
          playerId = user[0]?.user_id
        }
        let name = req.body.name + "-" + uuid.slice(0,3)
        playerInsert.run(gameId, caseUpperCode, Date.now(), playerId, uuid, name, 0, gameExists[0]?.public_uuid);
        setAsPlayerByName.run("player", name)
      }
      
      res.status(200)
      return res.json(
        {
          playerUuid: uuid
        }
      )
    }
    else {
      console.log("game not found")
      console.log(gameExists)
      let mostRecentGame = getMostRecentGame.all();
      console.log(mostRecentGame)
      res.sendStatus(404)
    }
  } 
  else {
    res.sendStatus(422)
  }
});

app.get('/v1/playerDetails', (req, res) => {
  //console.log(req.cookies.playerUuid)
  let player = getPlayer.all(req.cookies.playerUuid)
  ////console.log(player)
  // //console.log(player[0])
  if (player[0] == undefined) {
    res.sendStatus(404)
  } else {
    res.json(
      {
        name: player[0]?.name,
        score: player[0]?.score,
        room: player[0]?.game_code
      }
    )
  }
})

app.get('/v1/quiz/:uuid', checkQuizAccess, (req, res) => {
  let testUuid = "abcd";
  //console.log(testUuid)

  let quiz = quizGetByUuid.all(req.params.uuid);

  let questions = getQuestions.all(quiz[0]?.id)
  let sanitizedQuestions = []
  for (let question of questions) {
    //console.log("loop")
    sanitizedQuestions.push({ "title": question.title, "img_link": question.img_link })
  }
  if (quiz[0] == undefined) {
    return res.status(404).send("quiz not found")
  }
  let playCount = getPlayCountForQuiz.get(quiz[0]?.id)['COUNT(*)']
  if (playCount == undefined || playCount == null) {
    playCount = 0
  }
  let Maker = getuserById.get(quiz[0]?.user_id)
  let userNameOfMaker = Maker?.name
  let userUuidOfMaker = Maker?.public_uuid
  if (userNameOfMaker == undefined || userNameOfMaker == null) {
    userNameOfMaker = "An unknown user"
  }
  return res.json(
    {
      title: quiz[0]?.title,
      img_link: quiz[0]?.img_link,
      questions: sanitizedQuestions,
      playCount: playCount,
      madeby: userNameOfMaker,
      madebyuuid: userUuidOfMaker,
      created: quiz[0]?.time_created
    }
  )
});

function generateCode(len) {
  let code = '';
  for (let i = 0; i < len; i++) {
    let randNum = 97;
    randNum += (Math.floor(Math.random() * 25))
    //console.log(randNum)
    code += (String.fromCharCode(randNum));
  }
  return code;
}

app.put('/v1/host/:uuid', checkQuizAccess, (req, res) => {
  console.log("host request received" + req.params?.uuid + " " + req?.cookies?.sessionToken)
  //console.log("host request received")
  let sessionToken = req?.cookies?.sessionToken
  let tokenUser = sessionToken ? getUserIdByToken.all(sessionToken) : []
  let uuidGivenToClient;
  if (tokenUser[0]?.user_id !== undefined) {
    let userUser = getuserById.all(tokenUser[0]?.user_id)
    uuidGivenToClient = userUser[0]?.public_uuid
  } else {
    uuidGivenToClient = uuidv4();
  }

  let gamecode = generateCode(6)
  let gameExists = gameCheck.all(gamecode);
  while (gameExists[0]?.active != undefined && gameExists[0]?.active != 0) {
    gamecode = generateCode(6)
    gameExists = gameCheck.all(gamecode);
  }
  
  gameInsert.run(uuidGivenToClient, gamecode, 100, 1, 0);
  let quiz = quizGetByUuid.all(req.params?.uuid);
  updateQuizIdInGame.run(quiz[0]?.id, gamecode);
  let game = gameCheck.all(gamecode);
  hostInsert.run(game[0]?.id, gamecode, Date.now(), uuidGivenToClient, uuidGivenToClient, "host", 0, "host", game[0]?.public_uuid);
  res.cookie('playerUuid', uuidGivenToClient, { maxAge: (3600000), httpOnly: true })
  res.status(200)
  res.json(
    {
      roomCode: gamecode,
      uuid: uuidGivenToClient
    }
  )
  insertPlayForQuiz.run(quiz[0]?.id, uuidGivenToClient, gamecode, Date.now());
  updatePlayCount.run(quiz[0]?.play_count + 1, quiz[0]?.id)
  updateGameTime.run(Date.now(), gamecode)
  updateGameUuid.run(uuidv4(), gamecode)
});

app.get('/v1/question/:roomCode', (req, res) => {
  let currentQuestionNumber = getGameState.get(req.params?.roomCode)
  if (currentQuestionNumber?.state == undefined) {
    return res.sendStatus(404)
  }
  let question = getQuestionByRoomCodeAndOrder.all(req.params?.roomCode, Math.floor(currentQuestionNumber?.state / 2));
  let sanitizedQuestion = []
  if (question[0] != undefined) {
    sanitizedQuestion.push({
      title: question[0]?.title,
      img_link: question[0]?.img_link,
      score_value: question[0]?.score_value,
      time_given: question[0]?.time_given,
      randomize_order: question[0]?.randomize_order,
      type: question[0]?.type,
    })
  } else {
    return res.sendStatus(404)
  }
  console.log("question id: " + question[0]?.id)
  let answerOptions = getAnswerOptionsByQuestionId.all(question[0]?.id)
  let sanitizedAnswerOptions = []
  for (let i = 0; i < answerOptions?.length; i++) {
    sanitizedAnswerOptions.push({
      answer: answerOptions[i]?.answer,
      order_number: answerOptions[i]?.order_number,
    })
  }
  let questionCount = getQuestionCountByRoomCode.get(req.params?.roomCode)['COUNT(*)']
  let isFinalQuestion = false
  let questionNumber = Math.floor(currentQuestionNumber?.state / 2)
  let questionNumberForClient = questionNumber + 1
  let questionCountForClient = questionCount
  console.log("questionNumberForClient: " + questionNumberForClient)
  console.log("questionCountForClient: " + questionCountForClient)
  if (questionNumberForClient > questionCountForClient) {
    isFinalQuestion = true
  }
  return res.json(
    {
      question: sanitizedQuestion[0],
      answerOptions: sanitizedAnswerOptions,
      isFinalQuestion: isFinalQuestion
    }
  )
});

httpServer.listen(8080, () => {
  //console.log(`Server listening on port 8080`);
});

app.get('/v1/role', (req, res) => {
  let player = getPlayer.all(req.cookies.playerUuid)
  if (player[0] == undefined) {
    res.sendStatus(404)
  } else {
    res.json(
      {
        role: player[0]?.role
      }
    )
  }
})

app.put('/v1/answer/:roomCode', (req, res) => {
  let player = getPlayer.all(req.cookies.playerUuid)
  if (player[0] == undefined) {
    return res.sendStatus(404)
  }
  let orderNumber = req.body?.order_number
  let question = getQuestionByRoomCodeAndOrder.all(req.params?.roomCode, Math.floor(getGameState.get(req.params?.roomCode)?.state / 2));
  if (question[0] == undefined) {
    return res.sendStatus(404)
  }
  let hasAlreadyAnswered = hasAnswered.get(req.params?.roomCode, question[0]?.id, player[0]?.uuid)
  if (hasAlreadyAnswered != undefined) {
    return res.sendStatus(409)
  }
  let game = getGameByCode.all(req.params?.roomCode)
  insertAnswerForPlayer.run(req.params?.roomCode, question[0]?.id, player[0]?.uuid, orderNumber, 0, Date.now(), game[0]?.public_uuid)
  let correctAnswers = getCorrectAnswersByQuestionId.all(question[0]?.id)
  let isCorrectAnswerSelected = false
  for (let i = 0; i < correctAnswers.length; i++) {
    if (correctAnswers[i].order_number === orderNumber) isCorrectAnswerSelected = true
  }
  console.log("roomCode: " + req.params?.roomCode)
  let answerCount = getAnswerCountForQuestion.get(req.params?.roomCode, question[0]?.id)['COUNT(*)']
  console.log("answerCount: " + answerCount)
  io.to(req.params?.roomCode + "host").emit("answerCount", answerCount)
  io.to(req.params?.roomCode).emit("answerCount", answerCount)
  let questionStartTime = getLatestGameStateChange.get(req.params?.roomCode)
  questionStartTime = questionStartTime?.time_changed
  let timeTaken = Date.now() - questionStartTime
  let leftOverTime = question[0]?.time_given * 1000 - timeTaken
  let leftOverTimeSeconds = leftOverTime / 1000
  console.log("leftOverTime: " + leftOverTime)
  console.log("timeTaken: " + timeTaken)
  let didNotAnswerInTime = false
  if (timeTaken > question[0]?.time_given * 1000) {
    didNotAnswerInTime = true
  }
  if (didNotAnswerInTime) {
    updateCorrectnessForPlayer.run(2, req.params?.roomCode, question[0]?.id, player[0]?.uuid)
    res.status(200)
    return res.json(
      {
        correct: false,
        didNotAnswerInTime: true
      }
    )
  }
  if (isCorrectAnswerSelected && player[0]?.role !== "host" && question[0]?.type === "multipleChoice" && question[0]?.score_value != undefined && question[0]?.score_value != null && question[0]?.score_value > 0) {
    console.log("points to give: " + Math.floor(leftOverTimeSeconds * question[0]?.score_value / question[0]?.time_given))
    let scoreAddition = Math.floor(leftOverTimeSeconds * question[0]?.score_value / question[0]?.time_given)
    let newScore = player[0]?.score + scoreAddition;
    updatePlayerScore.run(newScore, player[0]?.uuid)
    updatePointsGivenForAnswer.run(scoreAddition, req.params?.roomCode, player[0]?.uuid, question[0]?.id)
    updateCorrectnessForPlayer.run(1, req.params?.roomCode, question[0]?.id, player[0]?.uuid)
    res.status(200)
    return res.json(
      {
        correct: true,
        newScore: player[0]?.score + question[0]?.score_value
      }
    )
  }
  res.status(200)
  return res.json(
    {
      correct: false
    }
  )
});

app.get('/v1/answerstatus/:roomCode', (req, res) => {
  let roomCode = req.params?.roomCode
  let player = getPlayer.all(req.cookies.playerUuid)
  if (player[0] == undefined) {
    return res.sendStatus(404)
  }
  if (player[0]?.role === "host") {
    return res.sendStatus(403)
  }
  let answer = isCorrectAnswer.all(req.params?.roomCode, player[0]?.uuid)
  if (answer == undefined) {
    return res.sendStatus(404)
  }
  let correctTrueFalse = answer[0]?.is_correct
  if (correctTrueFalse == 1) {
    correctTrueFalse = true
  } else {
    correctTrueFalse = false
  }
  let placeOnLeaderboard = getPlayersPlace.get(req.params?.roomCode, player[0]?.uuid)
  placeOnLeaderboard = placeOnLeaderboard['COUNT(*)'] + 1
  if (placeOnLeaderboard == undefined && placeOnLeaderboard == null) {
    return res.sendStatus(404)
  }
  let leaderboard = getPlayersSortedScore.all(req.params?.roomCode)
  let pointsToPersonAhead = leaderboard[placeOnLeaderboard - 2]?.score - leaderboard[placeOnLeaderboard - 1]?.score
  let personAheadName = leaderboard[placeOnLeaderboard - 2]?.name
  if (pointsToPersonAhead == undefined && pointsToPersonAhead == null) {
    pointsToPersonAhead = 0
  }
  let placeMsg = ""
  if (placeOnLeaderboard <= 5) {
    placeMsg = "You're on the leaderboard!"
  } else {
    placeMsg = `You're in ${placeOnLeaderboard}th place. ${pointsToPersonAhead} points behind ${personAheadName}.`
  }
  let ranOutOfTime = false;
    let correctness = getLatestCorrectnessForPlayer.get(roomCode, player[0]?.uuid)
    console.log("correctness: " + correctness);
    if (correctness?.is_correct > 1) {
      ranOutOfTime = true;
    }
  console.log("correctTrueFalse: " + correctTrueFalse)
  console.log("placeOnLeaderboard 3: " + placeOnLeaderboard)
  console.log("placeMsg: " + placeMsg)
  console.log("ranOutOfTime: " + ranOutOfTime)
  return res.json({
    msg: placeMsg,
    ranOutOfTime: ranOutOfTime,
    status: correctTrueFalse
  })
});

app.get('/v1/playercount/:roomCode', (req, res) => {
  let playerCount = getPlayerCount.all(req.params?.roomCode);
  if (playerCount[0] == undefined) {
    return res.sendStatus(404)
  }
  return res.json({
    count: playerCount[0]['COUNT(*)']
  })
});

app.get('/v1/gameexists/:roomCode', (req, res) => {
  let gameExists = gameCheck.all(req.params?.roomCode);
  if (gameExists[0]?.active != undefined && gameExists[0]?.active != 0) {
    return res.sendStatus(200)
  }
  return res.sendStatus(404)
});

//route that clients automatically send to if time ran out
app.put('/v1/autolateanswer/:roomCode', (req, res) => {
  console.log("autolateanswer received")
  let player = getPlayer.all(req.cookies.playerUuid)
  if (player[0] == undefined) {
    console.log("player not found")
    return res.sendStatus(404)
  }
  if (player[0]?.role === "host") {
    console.log("host tried to send late answer")
    return res.sendStatus(403)
  }
  let question = getQuestionByRoomCodeAndOrder.all(req.params?.roomCode, Math.floor(getGameState.get(req.params?.roomCode)?.state / 2));
  if (question[0] == undefined) {
    console.log("question not found")
    return res.sendStatus(404)
  }
  let hasAlreadyAnswered = hasAnswered.get(req.params?.roomCode, question[0]?.id, player[0]?.uuid)
  if (hasAlreadyAnswered != undefined) {
    console.log("player already answered")
    return res.sendStatus(409)
  }
  console.log("inserting late answer for player " + player[0]?.uuid + " for question " + question[0]?.id)
  let game = getGameByCode.all(req.params?.roomCode)
  insertAnswerForPlayer.run(req.params?.roomCode, question[0]?.id, player[0]?.uuid, null, 2, Date.now(), game[0]?.public_uuid)
  updatePointsGivenForAnswer.run(0, req.params?.roomCode, player[0]?.uuid, question[0]?.id)
  return res.sendStatus(200)
});

app.get('/v1/multiplechoiceanswers/:roomCode', (req, res) => {
  let player = getPlayer.all(req.cookies.playerUuid)
  if (player[0]?.role != "host") {
    return res.sendStatus(403)
  }
  let question = getQuestionByRoomCodeAndOrder.all(req.params?.roomCode, Math.floor(getGameState.get(req.params?.roomCode)?.state / 2));
  if (question[0] == undefined) {
    console.log("question not found")
    return res.sendStatus(404)
  }
  let answerOptions = getAnswerOptionsByQuestionId.all(question[0]?.id)
  if (answerOptions[0] == undefined) {
    console.log("answer options not found")
    return res.sendStatus(404)
  }
  let answers = getAnswersForQuestion.all(req.params?.roomCode, question[0]?.id)
  if (answers[0] == undefined) {
    console.log("answers not found")
    return res.sendStatus(404)
  }
  let answerCounts = []
  for (let i = 1; i <= answerOptions?.length; i++) {
    let count = 0;
    for (let j = 0; j < answers?.length; j++) {
      if (answers[j]?.answer == i) {
        count++;
      }
    }
    answerCounts.push({
      answer_order: i,
      answer_text: answerOptions[i - 1]?.answer,
      count: count,
      correct: answerOptions[i - 1]?.is_correct == 1 ? true : false
    })
  }
  return res.json({
    answerCounts: answerCounts
  })
});

app.get('/v1/leaderboard/:roomCode', (req, res) => {
  let players = getPlayersSortedScoreNoConnect.all(req.params?.roomCode)
  if (players[0] == undefined) {
    return res.sendStatus(404)
  }
  let sanitizedPlayers = []
  for (let i = 0; i < players?.length; i++) {
    sanitizedPlayers.push({
      name: players[i]?.name,
      score: players[i]?.score,
      place: i + 1
    })
  }
  return res.json({
    players: sanitizedPlayers
  })
});

app.get('/v1/nomorequestions/:roomCode', (req, res) => {
  let currentQuestionNumber = getGameState.get(req.params?.roomCode)
  let questionCount = getQuestionCountByRoomCode.get(req.params?.roomCode)['COUNT(*)']
  if (currentQuestionNumber == undefined) {
    return res.sendStatus(404)
  }
  return res.json({
    noMoreQuestions: currentQuestionNumber?.state / 2 >= questionCount
  })
});

app.get('/v1/search/:query', (req, res) => {
  let query = req.params?.query
  console.log("search query: " + query)
  if (query == undefined || query == null || query == "") {
    return res.sendStatus(422)
  }
  let words = query.split(" ")
  let searchResults = []
  for (let i = 0; i < words.length; i++) {
    let results = getQuizByWordInTitle.all(`%${words[i]}%`)
    for (let j = 0; j < results.length; j++) {
      //get search term count in title
      let count = 0;
      for (let k = 0; k < words.length; k++) {
        if (results[j]?.title?.toLowerCase().includes(words[k]?.toLowerCase())) {
          count++;
        }
      }
      if (!searchResults.some(e => e.title === results[j].title)) {
        searchResults.push(
          {
            title: results[j]?.title,
            img_link: results[j]?.img_link,
            uuid: results[j]?.public_uuid,
            count: count
          }
        )
      }
    }
  }
  let uniqueResults = []
  for (let i = 0; i < searchResults.length; i++) {
    if (!uniqueResults.some(e => e.title === searchResults[i].title)) {
      uniqueResults.push(searchResults[i])
    }
  }
  let resultsByAppearanceCount = uniqueResults.sort((a, b) => b.count - a.count).slice(0, 50)
  console.log("search results: " + JSON.stringify(resultsByAppearanceCount))
  let wasLeftOverResults = false;
  if (uniqueResults.length > 30) {
    wasLeftOverResults = true;
  }

  //testing
  /*let exampleSearchResults = []
  for (let i = 0; i < 30; i++) {
    exampleSearchResults.push(
      {
        title: "Example Quiz " + (i + 1),
        img_link: "https://placehold.co/600x400",
        uuid: uuidv4(),
        count: 1
      }
    )
  }*/
  return res.json({
    searchResults: resultsByAppearanceCount,
    nextPageAvailable: wasLeftOverResults
  })
});

app.get('/v1/account/:uuid', checkAccountAccess, (req, res) => {
  let user = getuserByPublicUuid.all(req.params?.uuid)
  if (user[0] == undefined) {
    return res.sendStatus(404)
  }
  return res.json({
    name: user[0]?.name,
    uuid: user[0]?.public_uuid
  })
})

app.get('/v1/account/:uuid/quizzes', checkAccountAccess, (req, res) => {
  let user = getuserByPublicUuid.all(req.params?.uuid)
  if (user[0] == undefined) {
    return res.sendStatus(404)
  }
  let quizzes = getQuizzesByUserId.all(user[0]?.id)
  if (quizzes[0] == undefined) {
    // testing
    // return res.sendStatus(404)
  }
  let sanitizedQuizzes = []
  for (let i = 0; i < quizzes?.length; i++) {
    sanitizedQuizzes.push({
      title: quizzes[i]?.title,
      img_link: quizzes[i]?.img_link,
      uuid: quizzes[i]?.public_uuid
    })
  }
  //testing
  /* for (let i = 0; i < 30; i++) {
    sanitizedQuizzes.push({
      title: "Account quizzes placeholder " + (i + 1),
      img_link: "https://placehold.co/600x400",
      uuid: uuidv4()
    })
  } */
  console.log("sanitizedQuizzes: " + JSON.stringify(sanitizedQuizzes))
  return res.json({
    quizzes: sanitizedQuizzes
  })
})

app.get('/v1/quiz/:uuid/playcount', checkQuizAccess, (req, res) => {
  let quiz = quizGetByUuid.all(req.params?.uuid);
  if (quiz[0] == undefined || quiz[0] == null) {
    return res.sendStatus(404);
  }
  let playCount = getPlayCountForQuiz.get(quiz[0]?.id);
  if (playCount['COUNT(*)'] == undefined || playCount['COUNT(*)'] == null) {
    return res.sendStatus(404);
  }
  return res.json({
    playCount: playCount['COUNT(*)']
  })
})

app.get('/v1/profile/:uuid', (req, res) => {
  let user = getuserByPublicUuid.all(req.params?.uuid)
  if (user[0] == undefined) {
    return res.sendStatus(404)
  }
  let quizzes = getQuizzesByUserId.all(user[0]?.id)
  if (quizzes[0] == undefined || quizzes[0] == null) {
    quizzes = []
  }
  let sanitizedQuizzes = []
  for (let i = 0; i < quizzes?.length; i++) {
    sanitizedQuizzes.push({
      title: quizzes[i]?.title,
      img_link: quizzes[i]?.img_link,
      uuid: quizzes[i]?.public_uuid
    })
  }
  let quizCount = getPublicQuizzesByUserId.all(user[0]?.id)['COUNT(*)']
  if (quizCount == undefined || quizCount == null) {
    quizCount = 0
  }
  let totalPlayCount = getPlayCountOfTheUsersQuizzes.all(user[0]?.id)['COUNT(*)']
  if (totalPlayCount == undefined || totalPlayCount == null) {
    totalPlayCount = 0
  }
  //testing
  for (let i = 0; i < 30; i++) {
    sanitizedQuizzes.push({
      title: "Non existing profile quizzes placeholder " + (i + 1),
      img_link: "https://placehold.co/600x400",
      uuid: uuidv4()
    })
  }
  return res.json({
    name: user[0]?.name,
    uuid: user[0]?.public_uuid,
    quizcount: quizCount,
    playcount: totalPlayCount,
    quizzes: sanitizedQuizzes
  })
})

app.get('/v1/quiz/edit/details/:uuid', checkQuizAccessForEdit, (req, res) => {
  let quiz = quizGetByUuid.all(req.params?.uuid);
  console.log("quiz: " + JSON.stringify(quiz))
  if (quiz[0] == undefined || quiz[0] == null) {
    console.log("quiz not found after creation")
    return res.sendStatus(404);
  }
  let questions = getQuestions.all(quiz[0]?.id);
  let sanitizedQuestions = [];
  for (let i = 0; i < questions?.length; i++) {
    let answerOptions = getAnswerOptionsByQuestionId.all(questions[i]?.id);
    sanitizedQuestions.push({
      id: questions[i]?.id,
      order_number: questions[i]?.order_number,
      title: questions[i]?.title,
      img_link: questions[i]?.img_link,
      type: questions[i]?.type,
      score_value: questions[i]?.score_value,
      time_given: questions[i]?.time_given,
      randomize_order: questions[i]?.randomize_order === 1,
      answerOptions: answerOptions.map(answer => ({
        id: answer.id,
        answer: answer.answer,
        order_number: answer.order_number,
        is_correct: answer.is_correct === 1
      }))
    });
  }
  return res.json({
    title: quiz[0]?.title,
    img_link: quiz[0]?.img_link,
    language: quiz[0]?.language,
    private: quiz[0]?.private === 1,
    questions: sanitizedQuestions,
    playCount: quiz[0]?.playCount,
    timeCreated: quiz[0]?.time_created,
    playCount: quiz[0]?.play_count
  });
});

app.put('/v1/create/quiz', checkAccountAccessForCreation, (req, res) => {
  let title = req.body?.title;
  let img_link = req.body?.img_link;
  let language = req.body?.language;
  let token = req?.cookies?.sessionToken;
  let userId = getUserIdByToken.all(token)[0]?.user_id;
  let uuid = getuserById.get(userId)?.public_uuid;
  let privateStatus = req.body?.private;

  if (uuid == undefined || uuid == null) {
    return res.status(401).json({ error: "Invalid session token" });
  }

  if (title == undefined || img_link == undefined || language == undefined || uuid == undefined || privateStatus == undefined || title == "" || img_link == "" || language == "" || uuid == "" || privateStatus == null) {
    return res.status(422).json({ error: "Missing required fields" });
    
  }

  let user = getuserById.all(userId);
  console.log("user: " + JSON.stringify(user))
  if (user[0] == undefined || user[0] == null) {
    return res.status(404).json({ error: "Please log in again as a valid user" });
  }
  if (title.length > 100 || img_link.length > 500 || language.length > 50) {
    return res.status(422).json({ error: "Input exceeds maximum length" });
  }
  let userQuizCount = getUserQuizCountIncludingPrivate.all(user[0]?.id)['COUNT(*)'];
  if (userQuizCount >= 500) {
    return res.status(403).json({ error: "You have reached the maximum number of quizzes allowed" });
  }
  // play_count, time_created, title, img_link, language, private
  let newQuizUuid = uuidv4();
  quizInsert.run(user[0]?.id, newQuizUuid, 0, Date.now(), title, img_link, language, privateStatus ? 1 : 0);
  let newQuiz = quizGetByUuid.all(newQuizUuid);
  console.log("newQuiz: " + JSON.stringify(newQuiz))
  let newQuizId = newQuiz[0]?.id;
  let newQuizPublicUuid = newQuiz[0]?.public_uuid;
  console.log("newQuizId: " + newQuizId)
  if (newQuizId == undefined) {
    return res.status(500).json({ error: "Failed to create quiz" });
  } else {
    return res.status(200).json({ quizid: newQuizPublicUuid });
  }
});

app.put('/v1/quiz/edit/private/:uuid', checkQuizAccessForEdit, (req, res) => {
  console.log("edit private request received for quiz: " + req.params?.uuid)
  let quiz = quizGetByUuid.all(req.params?.uuid);
  let privateStatus = req.body?.private;
  if (quiz.length === 0) {
    return res.sendStatus(404);
  }
  if (privateStatus === undefined || privateStatus === null) {
    return res.status(422).json({ error: "Missing required fields" });
  }
  if (privateStatus !== true && privateStatus !== false) {
    return res.status(422).json({ error: "Invalid value for private field" });
  }
  console.log("quiz: " + JSON.stringify(quiz));
  if (privateStatus) { 
    console.log("setting quiz to private")
    updateQuizPrivacy.run(1, quiz[0]?.id);
  } else {
    console.log("setting quiz to public")
    updateQuizPrivacy.run(0, quiz[0]?.id);
  }
  return res.sendStatus(200);
});

app.put('/v1/quiz/edit/language/:uuid', checkQuizAccessForEdit, (req, res) => {
  console.log("edit language request received for quiz: " + req.params?.uuid)
  let quiz = quizGetByUuid.all(req.params?.uuid);
  let language = req.body?.language;

  if (quiz.length === 0) {
    return res.sendStatus(404);
  }
  if (language === undefined || language === null || language === "") {
    return res.status(422).json({ error: "Missing required fields" });
  }
  updateQuizLanguage.run(language, quiz[0]?.id);
  return res.sendStatus(200);
});

app.put('/v1/quiz/edit/title/:uuid', checkQuizAccessForEdit, (req, res) => {
  console.log("edit title request received for quiz: " + req.params?.uuid)
  let quiz = quizGetByUuid.all(req.params?.uuid);
  let title = req.body?.title;
  if (quiz.length === 0) {
    return res.sendStatus(404);
  }
  if (title === undefined || title === null || title === "") {
    return res.status(422).json({ error: "Missing required fields" });
  }
  updateQuizTitle.run(title, quiz[0]?.id);
  return res.sendStatus(200);
});

app.put('/v1/quiz/edit/imglink/:uuid', checkQuizAccessForEdit, (req, res) => {
  console.log("edit imglink request received for quiz: " + req.params?.uuid)
  let quiz = quizGetByUuid.all(req.params?.uuid);
  let imgLink = req.body?.img_link;
  if (quiz.length === 0) {
    return res.sendStatus(404);
  }
  if (imgLink === undefined || imgLink === null || imgLink === "") {
    return res.status(422).json({ error: "Missing required fields" });
  }
  updateQuizImgLink.run(imgLink, quiz[0]?.id);
  return res.sendStatus(200);
});

app.put('/v1/create/question/multiplechoice/:quizUuid', checkQuizAccessForEdit, (req, res) => {
  console.log("create multiple choice question request received for quiz: " + req.params?.quizUuid);
  let quiz = quizGetByUuid.get(req.params?.quizUuid);
  if (quiz == undefined) return res.sendStatus(404);

  let title = req.body?.title;
  let imgLink = req.body?.img_link;
  let scoreValue = req.body?.score_value;
  let timeGiven = req.body?.time_given;
  let answers = req.body?.answers;
  let randomizeOrder = req.body?.randomize_order;
  if (randomizeOrder === undefined || randomizeOrder === null || randomizeOrder === "" || (randomizeOrder !== 1 && randomizeOrder !== 0)) {
    return res.status(422).json({ error: "Invalid randomize order value" });
  }

  if (title == undefined || title == "" || scoreValue == undefined || timeGiven == undefined || !Array.isArray(answers) || answers.length < 2 || answers.length > 4) {
    return res.status(422).json({ error: "Incomplete multiple choice question" });
  }
  if (imgLink == undefined) imgLink = "";
  if (!Number.isInteger(Number(scoreValue)) || Number(scoreValue) < 0) return res.status(422).json({ error: "Invalid score" });
  if (!Number.isInteger(Number(timeGiven)) || Number(timeGiven) <= 0) return res.status(422).json({ error: "Invalid time" });

  let hasCorrectAnswer = false;
  for (let i = 0; i < answers.length; i++) {
    if (answers[i]?.answer == undefined || answers[i]?.answer == "") {
      return res.status(422).json({ error: "Every answer needs text" });
    }
    if (answers[i].is_correct) hasCorrectAnswer = true;
  }
  if (!hasCorrectAnswer) return res.status(422).json({ error: "No correct answer selected" });

  let questions = getQuestions.all(quiz.id);
  let orderNumber = questions.length + 1;
  questionInsert.run(quiz.id, "multipleChoice", orderNumber, imgLink, Number(scoreValue), Number(timeGiven), title, randomizeOrder);
  let question = getQuestion.get(quiz.id, orderNumber);
  if (question == undefined) return res.sendStatus(500);

  answerOptionDeleteByQuestionId.run(question.id);
  for (let i = 0; i < answers.length; i++) {
    answerOptionInsert.run(question.id, answers[i].answer, i + 1, answers[i].is_correct ? 1 : 0);
  }
  return res.status(200).json({ orderNumber: orderNumber - 1 });
});

app.put('/v1/quiz/edit/question/multiplechoice/:quizUuid/:orderNumber', checkQuizAccessForEdit, (req, res) => {
  let quiz = quizGetByUuid.get(req.params?.quizUuid);
  let orderNumber = Number(req.params?.orderNumber) + 1;
  let question = getQuestion.get(quiz?.id, orderNumber);
  if (question == undefined) return res.sendStatus(404);

  let title = req.body?.title;
  let imgLink = req.body?.img_link;
  let scoreValue = req.body?.score_value;
  let timeGiven = req.body?.time_given;
  let answers = req.body?.answers;
  let randomizeOrder = req.body?.randomize_order;

  console.log("edited multiple choice question received: " + JSON.stringify(req.body));

  if (title == undefined || scoreValue == undefined || timeGiven == undefined || !Array.isArray(answers) || answers.length < 2 || answers.length > 4) {
    return res.status(422).json({ error: "Invalid multiple choice question" });
  }
  if (imgLink == undefined) imgLink = "";

  let correctAnswers = answers.filter(answer => answer.is_correct);
  if (correctAnswers.length < 1) {
    return res.status(422).json({ error: "A multiple choice question needs at least one correct answer" });
  }
  if (title == "") return res.status(422).json({ error: "Question title is required" });
  if (!Number.isInteger(Number(scoreValue)) || Number(scoreValue) < 0) {
    return res.status(422).json({ error: "Invalid score" });
  }
  if (!Number.isInteger(Number(timeGiven)) || Number(timeGiven) <= 0) {
    return res.status(422).json({ error: "Invalid time" });
  }
  if (randomizeOrder !== 1 && randomizeOrder !== 0) {
    return res.status(422).json({ error: "Invalid randomize order value" });
  }
  for (let i = 0; i < answers.length; i++) {
    if (answers[i]?.answer == undefined || answers[i]?.answer == "") {
      return res.status(422).json({ error: "Every answer needs text" });
    }
  }

  updateQuestion.run(title, imgLink, scoreValue, timeGiven, randomizeOrder, question.id);
  answerOptionDeleteByQuestionId.run(question.id);
  for (let i = 0; i < answers.length; i++) {
    if (answers[i]?.answer == undefined) return res.status(422).json({ error: "Invalid answer option" });
    answerOptionInsert.run(question.id, answers[i].answer, i + 1, answers[i].is_correct ? 1 : 0);
  }
  return res.sendStatus(200);
});

app.delete('/v1/quiz/edit/question/:quizUuid/:orderNumber', checkQuizAccessForEdit, (req, res) => {
  let quiz = quizGetByUuid.get(req.params?.quizUuid);
  let orderNumber = Number(req.params?.orderNumber) + 1;
  let question = getQuestion.get(quiz?.id, orderNumber);
  if (question == undefined) return res.sendStatus(404);

  answerOptionDeleteByQuestionId.run(question.id);
  questionDelete.run(question.id);

  let questions = getQuestions.all(quiz.id);
  for (let i = 0; i < questions.length; i++) {
    updateQuestionOrder.run(i + 1, questions[i].id);
  }
  return res.sendStatus(200);
});

app.put('/v1/quiz/edit/question/order/:quizUuid/:orderNumber', checkQuizAccessForEdit, (req, res) => {
  let quiz = quizGetByUuid.get(req.params?.quizUuid);
  let orderNumber = Number(req.params?.orderNumber) + 1;
  let direction = req.body?.direction;
  if (direction != -1 && direction != 1) return res.status(422).json({ error: "Invalid direction" });

  let questions = getQuestions.all(quiz?.id);
  let questionIndex = orderNumber - 1;
  let swapIndex = questionIndex + direction;
  if (swapIndex < 0 || swapIndex >= questions.length) return res.sendStatus(200);

  updateQuestionOrder.run(questionIndex + 1, questions[swapIndex].id);
  updateQuestionOrder.run(swapIndex + 1, questions[questionIndex].id);
  return res.sendStatus(200);
});

app.get('/v1/account/:uuid/games', checkAccountAccess, (req, res) => {
  console.log(getMostRecentGame.get())
  let user = getuserByPublicUuid.all(req.params?.uuid)
  if (user[0] == undefined) {
    console.log("user not found")
    return res.sendStatus(404)
  }
  let games = getGamesByUserId.all(user[0]?.public_uuid)
  if (games[0] == undefined) {
    console.log("games not found")
    return res.sendStatus(404)
  }
  let sanitizedGames = []
  for (let i = 0; i < games.length; i++) {
    if (games[i]?.state == 0) {
      continue; // Skip games that never got started
    }
    let quiz = quizGetById.all(games[i]?.quiz_id)
    sanitizedGames.push({
      title: quiz[0]?.title,
      timePlayed: games[i]?.time_started,
      roomCode: games[i]?.room_code,
      quizUuid: quiz[0]?.public_uuid,
      gameUuid: games[i].public_uuid
    })
  }
  return res.json(
    {
      games: sanitizedGames
    }
  )
})

app.get('/v1/gamedetails/:gameUuid', checkWasHost, (req, res) => {
  let game = getGameByUuid.all(req.params?.gameUuid)
  if (game[0] == undefined) {
    return res.sendStatus(404)
  }
  let questions = getQuestions.all(game[0]?.quiz_id) 
  let sanitizedQuestions = [];
  for (let i = 0; i < questions?.length; i++) {
    sanitizedQuestions.push({
      id: questions[i]?.id,
      order_number: questions[i]?.order_number,
      title: questions[i]?.title,
      img_link: questions[i]?.img_link,
      type: questions[i]?.type,
      score_value: questions[i]?.score_value,
      time_given: questions[i]?.time_given,
      randomize_order: questions[i]?.randomize_order === 1
    });
  }
  let answers = []
  for (let i = 0; i < questions?.length; i++) {
    let questionAnswers = getAnswersForQuestionInGame.all(game[0]?.public_uuid, questions[i].id)
    answers[i] = questionAnswers;
  }
  let sanitizedAnswers = []
  for (let i = 0; i < questions?.length; i++) {
    let sanitizedQuestionAnswers = []
    for (let j = 0; j < answers[i]?.length; j++) {
      let player = getPlayer.all(answers[i][j]?.player_uuid)
      let answerOptions = getAnswerOptionsByQuestionId.all(questions[i]?.id)
      sanitizedQuestionAnswers.push({
        playerName: player[0]?.name,
        correct: answers[i][j]?.is_correct === 1,
        wasLate: answers[i][j]?.is_correct === 2,
        answer: answerOptions[Number(answers[i][j]?.answer) - 1]?.answer,
        timeTaken: answers[i][j]?.time_taken,
        scoreGiven: answers[i][j]?.points_given
      })
    }
    sanitizedAnswers.push({
      questionOrder: questions[i]?.order_number,
      inner_answers: sanitizedQuestionAnswers
    })
  }
  
  let players = getPlayersLeaderboardAfter.all(game[0]?.public_uuid)
  let sanitizedPlayers = []
  for (let i = 0; i < players?.length; i++) {
    sanitizedPlayers.push({
      name: players[i]?.name,
      score: players[i]?.score,
      place: i + 1
    })
  }
  let quiz = quizGetById.all(game[0]?.quiz_id)
  return res.json(
    {
      title: quiz[0]?.title,
      timePlayed: game[0]?.time_started,
      roomCode: game[0]?.room_code,
      quizUuid: quiz[0]?.public_uuid,
      questions: sanitizedQuestions,
      answers: sanitizedAnswers,
      leaderboard: sanitizedPlayers
    }
  )
})

app.put('/v1/account/:uuid/changeName', checkAccountAccess, (req, res) => {
  let user = getuserByPublicUuid.all(req.params?.uuid)
  if (user[0] == undefined) {
    return res.sendStatus(404)
  }
  let newName = req.body?.newName
  if (newName == undefined || newName == null || newName == "") {
    return res.status(422).json({ error: "Missing required fields" });
  }
  if (newName.length > 50) {
    return res.status(422).json({ error: "Name exceeds maximum length" });
  }
  if (newName === user[0]?.name) {
    return res.status(422).json({ error: "New name is the same as the current name" });
  }
  let doesAlreadyExist = getUserByName.all(newName)
  if (doesAlreadyExist[0] != undefined) {
    return res.status(409).json({ error: "Name already exists" });
  }
  updateUserName.run(newName, user[0]?.id)
  return res.sendStatus(200)
})

app.get('/v1/finalresults/player/:roomcode/:uuid', (req, res) => {
  let uuid = req.params?.uuid
  if (uuid == null || uuid == undefined || uuid == '') {
    console.log("uuid is null or undefined or empty")
    return res.sendStatus(422)
  }
  let player = getPlayerLimited.get(uuid)
  console.log(JSON.stringify(player))
  if (player == undefined || player == null) {
    console.log("player not found")
    return res.sendStatus(404)
  }
  let roomCode = req.params?.roomcode
  if (roomCode == null || roomCode == undefined || roomCode == '') {
    console.log("roomCode is null or undefined or empty")
    return res.sendStatus(422)
  }
  let gamePlayerList = getPlayersSortedScoreNoConnect.all(roomCode)
  if (gamePlayerList[0] == undefined || gamePlayerList[0] == null) {
    console.log("gamePlayerList not found")
    return res.sendStatus(404)
  }
  let placement = 1;
  let found = false;
  for (let i = 0; i < gamePlayerList.length; i++) {
    if (!found && gamePlayerList[i].uuid != uuid) {
      console.log(gamePlayerList[i].uuid + " != " + uuid)
      placement++;
    }
    if (gamePlayerList[i].uuid == uuid) {
      found = true;
    }
  }
  console.log("placement: " + placement); 
  let name = player?.name;
  let score = player?.score;
  let game = getMostRecentGameByCodeNoActive.get(roomCode)
  if (game?.quiz_id == null || game?.quiz_id == undefined) {
    console.log("quiz_id is null or undefined")
    return res.sendStatus(404)
  }
  let quiz = quizGetById.get(game?.quiz_id)
  if (quiz?.title == null || quiz?.title == undefined) {
    console.log("quiz title is null or undefined")
    return res.sendStatus(404)
  }
  let title = quiz?.title

  return res.json(
    {
      title: title,
      playerName: name,
      playerScore: score,
      playerPlacement: placement
    }
  )
})

app.get('/v1/finalresults/host/:roomcode', (req, res) => {
  let roomCode = req.params?.roomcode
  if (roomCode == null || roomCode == undefined || roomCode == '') {
    console.log("roomCode is null or undefined or empty")
    return res.sendStatus(422)
  }
  let game = getMostRecentGameByCodeNoActive.get(roomCode)
  if (game?.quiz_id == null || game?.quiz_id == undefined) {
    console.log("quiz_id is null or undefined")
    return res.sendStatus(404)
  }
  let quizUuid = quizGetById.get(game?.quiz_id)?.public_uuid
  if (quizUuid == null || quizUuid == undefined) {
    console.log("quizUuid is null or undefined")
    return res.sendStatus(404)
  }
  let gamePlayerList = getPlayersSortedScoreNoConnectStrictGameUUID.all(game?.public_uuid)
  if (gamePlayerList[0] == undefined || gamePlayerList[0] == null) {
    console.log("gamePlayerList not found")
    return res.sendStatus(404)
  }
  let sanitizedPlayers = []
  for (let i = 0; i < gamePlayerList?.length; i++) {
    sanitizedPlayers.push({
      name: gamePlayerList[i]?.name,
      score: gamePlayerList[i]?.score,
      place: i + 1
    })
  }
  let quiz = quizGetById.get(game?.quiz_id)
  if (quiz?.title == null || quiz?.title == undefined) {
    console.log("quiz title is null or undefined")
    return res.sendStatus(404)
  }
  let title = quiz?.title
  console.log("success on /v1/finalresults/host/:roomcode")
  return res.json(
    {
      title: title,
      players: sanitizedPlayers,
      gameUUID: game?.public_uuid
    }
  )
})

app.get('/v1/questionintermediary/:roomcode', (req, res) => {
  console.log("question intermediary request received for roomcode: " + req.params?.roomcode)
  let roomCode = req.params?.roomcode
  if (roomCode == null || roomCode == undefined || roomCode == '') {
    console.log("qeustion intermediary roomcode missing")
    res.sendStatus(422)
  }
  let game = getMostRecentGameByCodeNoActive.get(roomCode)
  if (game == null || game == undefined) {
    console.log("question intermediary game not found")
    return res.sendStatus(404)
  }
  let questionCount = getQuestionCountByRoomCode.get(roomCode)['COUNT(*)']
  if (questionCount == null || questionCount == undefined) {
    console.log("question intermediary question count not found")
    return res.sendStatus(404)
  }
  let questionNumber = Math.floor(game?.state / 2)
  let question = getQuestionByRoomCodeAndOrder.get(roomCode, questionNumber)
  let questionTitle = question?.title
  if (questionTitle == null || questionTitle == undefined) {
    console.log("question intermediary question title not found")
    return res.sendStatus(404)
  }
  let type = question?.type
  if (type == null || type == undefined) {
    console.log("question intermediary question type not found")
    return res.sendStatus(404)
  }
  let scoreValue = question?.score_value
  if (scoreValue == null || scoreValue == undefined) {
    console.log("question intermediary question score value not found")
    return res.sendStatus(404)
  }
  let additionalTime = 3000;
  let readingTime = calculateReadingTimeMs(questionTitle)
  console.log("reading time: " + readingTime + "ms, additional time: " + additionalTime + "ms")
  let totalTime = (Number(readingTime) + Number(additionalTime)) / 1000;
  return res.json({
    questionIndex: questionNumber,
    questionTitle: questionTitle,
    questionType: type,
    pointValue: scoreValue,
    questionIndex: questionNumber,
    questionTotal: questionCount,
    timeWaiting: totalTime
  })
})