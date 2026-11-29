import axios from "axios";
import { useState, useEffect } from 'react';
import { useParams } from 'react-router';
import TopBar from '../components/TopBar';
import BottomBar from '../components/BottomBar';
import apiBaseUrl from '../components/apiAdress.js';
import './GameResults.css';
import siteBaseUrl from '../components/baseAdress.js';

function GameResults() {
    let { gameid } = useParams();
    const [title, setTitle] = useState("");
    const [startTime, setStartTime] = useState("");
    const [roomCode, setRoomCode] = useState("");
    const [quizUuid, setQuizUuid] = useState("");
    const [hasTried, setHasTried] = useState(false);
    const [error, setError] = useState(null);
    const [leaderboard, setLeaderboard] = useState([]);
    const [questions, setQuestions] = useState([]);
    const [answers, setAnswers] = useState([]);

    useEffect(() => {
        axios.get(`${apiBaseUrl}/v1/gamedetails/${gameid}`, {
            withCredentials: true,
            headers: {
                'Content-Type': 'application/json'
            }
        })
        .then((res) => {
            console.log("Game details response:", res.data);
            setTitle(res.data?.title);
            setStartTime(res.data?.timePlayed);
            setRoomCode(res.data?.roomCode);
            setQuizUuid(res.data?.quizUuid);
            setLeaderboard(res.data?.leaderboard);
            setQuestions(res.data?.questions);
            setAnswers(res.data?.answers);
            setHasTried(true);
        })
        .catch((error) => {
            setHasTried(true);
            setError(error);
        });
    }, [gameid]);

    function handleCollapseClick(event) {
        const button = event.currentTarget;
        const content = button.nextElementSibling;
        if (content.style.display === "flex") {
            content.style.display = "none";
        } else {
            content.style.display = "flex";
        }
    }

    function determineAnswerClass(index) {
        let className = "gameResultsQuestionCollapseOpenBtn ";
        if (index === 0) {
            className += "firstAnswer";
        } else if (index === questions.length - 1) {
            className += "lastAnswer";
        } else {
            className += "middleAnswer";
        }
        return className;
    }

    return (
        <div className="gameResultsPage">
            <TopBar />
            <div className="gameResultsPageMain">
                {hasTried ? (
                    error ? (
                        <p className="gameResultsError">Error loading game results: {error.message}</p>
                    ) : (
                        <div className="gameResultsContent">
                            <div className="gameResultsInfo">
                                <p className="gameResultsTitle">{title}</p>
                                <div className="quizResultsInfoExtra">
                                    <p className="gameResultsRoomCode">Room Code: {roomCode}</p>
                                    <p className="gameResultsQuizUuid">Quiz UUID: {quizUuid}</p>
                                    <p className="gameResultsStartTime">Start Time: {new Date(startTime).toLocaleString()}</p>
                                </div>
                            </div>
                            <div className="gameResultsLeaderboard">
                                <p className="gameResultsLeaderboardTitle">Leaderboard</p>
                                {leaderboard.length > 0 ? (
                                    <div className="gameResultsLeaderboardList">
                                        {leaderboard.map((player, index) => (
                                            <div key={index} className="gameResultsLeaderboardItem">
                                                <p className="gameResultsLeaderboardItemName">{player.name}</p>
                                                <p className="gameResultsLeaderboardItemScore">{player.score}</p>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <p className="gameResultsLeaderboardEmpty">No players played this game.</p>
                                )}
                            </div>
                            <div className="gameResultsQuestions">
                                
                                {questions.length > 0 ? (
                                    <div className="gameResultsQuestionsList">
                                        <p className="gameResultsQuestionAnswersListTitle">Answers</p>
                                        <p className="gameResultsQuestionAnswersListHint">Click on a question to see the answers.</p>
                                        {questions.length > 0 ? (
                                            questions.map((question, index) => (
                                                <div key={index} className="gameResultsQuestionItem">
                                                    <button className={`${determineAnswerClass(index)}`} onClick={handleCollapseClick}> {question.title} </button>
                                                    <div className="gameResultsQuestionCollapseContent">
                                                        {answers[index].inner_answers?.length > 0 ? (
                                                            <div className="gameResultsQuestionAnswersList">
                                                                
                                                    
                                                                    
                                                                    {answers[index].inner_answers?.map((innerAnswer, innerIndex) => (
                                                                        <div key={innerIndex} className="gameResultsQuestionAnswerItem">
                                                                            {innerAnswer.playerName != null && <p className="gameResultsQuestionAnswerPlayer">{innerAnswer.playerName}</p>}
                                                                            {innerAnswer.answer != null && innerAnswer.answer != undefined && <p className="gameResultsQuestionAnswerText">{innerAnswer.answer}</p>}
                                                                            {innerAnswer.answer == null && <p className="gameResultsQuestionAnswerText noAnswer">No Answer</p>}
                                                                            {innerAnswer.scoreGiven != null && innerAnswer.scoreGiven != undefined && innerAnswer.scoreGiven != '' && <p className="gameResultsQuestionAnswerScore">{innerAnswer.scoreGiven}</p>}
                                                                            {innerAnswer.scoreGiven == null && <p className="gameResultsQuestionAnswerScore noScore">0</p>}
                                                                            {innerAnswer.scoreGiven == '' && <p className="gameResultsQuestionAnswerScore noScore">0</p>}
                                                                            {innerAnswer.playerName == null && <p className="gameResultsQuestionAnswerStatus noAnswer">No Answers</p>}
                                                                        </div>
                                                                    ))}
                                                                    
                                                               
                                                            </div>
                                                        ) : (
                                                            <p className="gameResultsQuestionAnswersEmpty">No answers found for this question.</p>
                                                        )}
                                                    </div>
                                                </div>
                                            ))
                                        ) : (
                                            <p className="gameResultsQuestionsEmpty">No questions found for this game.</p>
                                        )}
                                    </div>
                                ) : (
                                    <p className="gameResultsQuestionsEmpty">No questions found for this game.</p>
                                )}
                            </div>
                        </div>
                    )
                ) : (
                    <p className="gameResultsLoading">Loading game results...</p>
                )}
            </div>
            <BottomBar />
        </div>
    );
}

export default GameResults;