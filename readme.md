<h2> Kvisser: A self hosted quiz platform. </h2>
The goal of this project is to build a locally hosted service to replace services like kahoot. 
Built with react as the frontend framework and expressJS as the backend.
Currently in very early development.

Try it: https://kvisser.santtu.uk

IMPORTANT
   - Due to this using cookies to identify players if you want to host and play you have to make sure the two windows cookies are sepperate (for example a private and normal browsing window or two different browsers)
   - There is currently an occasional bug that will either not create the room given by the code or will open it but when the user joins the game their name will not show up in the player list. If this happens just refresh the host page to generate a new code.
 <p></p>

<h3>How to access the available features: </h3>

 - Both the quiz page and the ability to host lobbies are viewable when clicking on the hostable example quiz on the carousel on the first carousel in the home screen
 - To host the example quiz click the host button in the example quizzes page and then continue or login and try again. 
 - You can join a room by clicking on the play button and then typing in the 6 letter code visible on the hosts screen and then your chosen username.
 - To access to login/logout and sign up pages click on the login button in the top right corner of the site
 - To start a game, get at least one player in the room and then press start. This is also how you can see the multiple choice page.
 - The correct answer for the demo quiz is always answer 1
 - To access the leaderboard press the leaderboard button as the host after the time is up or everyone has answered
 - You'll see the status page after answering a question as the player
 - To access the search page click on the search icon in the bottom bar
 - To access your account page login or create an account and then click the icon in the bottom bar
 - To see your public profile copy the uuid from your profile and go to https://kvisser.santtu.uk/user/YourUUID
 - You can access the quiz creation from your personal account page
 - You can access the quiz editor after you create a quiz by clicking the associated button in the screen you'll be taken to after creation
 - You can access your game details after you host a game yet again in the profile. Click see details to see the leaderboard and what everyone answered.
 - Changing your username can be done trough the account page
 - To see their respective final results page you'll have to play a full game as a host or player.
 - To see the intermediary page between questions you just have to start a game


<p>Note: the page for changing your password is in your account page.</p>

To test locally:
run "npm i" and "npm run dev" in both the front-end and backend directiories.

Current features that exist:
  <p>The home page</p>
<img alt="image of home page" src="./readme/image.png" height="200"/>

  <p>Quiz pages</p>
<img alt="image of quiz specific page" src="./readme/image-1.png" height="200"/>

<p>Hosting a lobby</p>
<img alt="Image of hosting screen" src="./readme/image-2.png" height="200"/>

<p>Joining a lobby</p>
<img alt="Image of room joining screen" src="./readme/image-3.png" height="200"/>
<img alt="Image of waiting screen" src="./readme/image-4.png" height="200"/>

<p>The front page</p>
<img alt="Image of the front page" src="./readme/image-5.png" height="200"/>

<p>Auth pages (out of date images)</p>
<img alt="Image of login page" src="./readme/image-6.png" height="200"/>
<img alt="Image of logout page" src="./readme/image-7.png" height="200"/>
<img alt="Image of account creation page" src="./readme/image-8.png" height="200"/>
<img alt="Image of password changing page" src="./readme/image-9.png" height="200"/>

<p>The multiple choice question page</p>
<img alt="image of the multiple choice question page with the question active" src="./readme/image-10.png" height="200">
<img alt="image of the multiple choice question page with the results shown" src="./readme/image-11.png" height="200">

<p>The leaderboard page</p>
<img alt="image of the leaderboard page" src="./readme/image-15.png" height="200">

<p>The status page</p>
<img alt="image of the status page with a correct answer" src="./readme/image-12.png" height="200">
<img alt="image of the status page with an incrorrect answer" src="./readme/image-13.png" height="200">
<img alt="image of the status page with a late answer" src="./readme/image-14.png" height="200">

<p>the pages for quiz creation (missing images)</p>

<p>The question editor (missing images)</p>

<p>The list of games youve hosted (also missing images)</p>

<p>The details page of a game you've hosted showing the leaderboard and what everyone has answered (yet again missing images)</p>

<p>The page for changing your name (missing images)</p>

<p>Final results views for both the player and host (missing images)</p>

<p>The page between questions (missing images)</p>





