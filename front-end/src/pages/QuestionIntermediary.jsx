import axios from 'axios';
import { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router';
import TopBar from '../components/TopBar';
import apiBaseUrl from '../components/apiAdress.js';
import './QuestionIntermediary.css';
import BottomBar from '../components/BottomBar';

function QuestionIntermediary() {
    const navigate = useNavigate();
    const [hasTried, setHasTried] = useState(false);
    const [questionTitle, setQuestionTitle] = useState(null);
    const [points, setPoints] = useState(null);
    const [questionType, setQuestionType] = useState(null);
    const [questionIndex, setQuestionIndex] = useState(null);
    const [totalQuestions, setTotalQuestions] = useState(null);
    const [error, setError] = useState(null);
    const [timeLeft, setTimeLeft] = useState(0);
    const timerRef = useRef(null);
    let roomCodeLoStor = localStorage.getItem("roomCode");
    let uuidLoStor = localStorage.getItem("uuid");

    useEffect(() => {
        if (hasTried) {
            return;
        }
        axios.get(`${apiBaseUrl}/v1/questionintermediary/${roomCodeLoStor}`, {
            headers: {
                'Authorization': `Bearer ${uuidLoStor}`
            }
        })
        .then(response => {
            console.log(response.data);
            setQuestionTitle(response.data.questionTitle);
            setPoints(response.data.pointValue);
            setQuestionType(response.data.questionType);
            setQuestionIndex(response.data.questionIndex);
            setTotalQuestions(response.data.questionTotal);
            setTimeLeft(response.data.timeWaiting);
            setHasTried(true);
        })
        .catch(error => {
            setError(error);
            setHasTried(true);
        })
    }, [hasTried, roomCodeLoStor, uuidLoStor]);

    useEffect(() => {
        let timer = null;
        if (hasTried && !error) {
            timer = setInterval(() => {
                setTimeLeft(prevTime => {
                    if (prevTime <= 0) {
                        clearInterval(timer);
                        navigate(`/${questionType}`);
                        return 0;
                    }
                    return prevTime - 1;
                });
            }, 1000);
            timerRef.current = timer;
        }
        return () => {
            if (timerRef.current) {
                clearInterval(timerRef.current);
            }
        }
    }, [hasTried, error, questionType, navigate]);

    return (
        <div className='questionIntermediaryPage'>
            <TopBar />
            <div className='questionIntermediaryPageMain'>
                <p className='questionIntermediaryQuestionIndex'>{questionIndex} / {totalQuestions}</p>
                    <p className='questionIntermediaryTimerText'>{timeLeft}</p>
                <div className='questionIntermediaryDetailsDiv'>
                    <p className='questionIntermediaryQuestionType'>{questionType}</p>
                    <p className='questionIntermediaryQuestionText'>{questionTitle}</p>
                    <p className='questionIntermediaryQuestionScore'>{points}</p>
                </div>
            </div>
            <BottomBar />
        </div>
    )

}

export default QuestionIntermediary
