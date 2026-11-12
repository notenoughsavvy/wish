import './Landing.css'

const releasesUrl = 'https://github.com/notenoughsavvy/wish/releases'
const androidDownloadUrl = 'https://github.com/notenoughsavvy/wish/releases/download/mainstream-android-593857c8-43210770186/Mainstream-Android.apk'
const desktopDownloadUrl = 'https://github.com/notenoughsavvy/wish/releases/download/mainstream-desktop/Mainstream-Desktop-Setup.exe'

function AppPreview() {
  return <div className="landing-preview">
    <div className="landing-preview-phone">
      <div className="landing-phone-top"><span>9:41</span><span>●●● ◉ ▰</span></div>
      <div className="landing-phone-title"><strong>Chats</strong><span>⌕ ▣ •••</span></div>
      <div className="landing-stories">{[['＋','You'],['N','Niranjan'],['H','Haritha'],['V','Vish']].map(([letter,label])=><div key={label}><i>{letter}</i><small>{label}</small></div>)}</div>
      <div className="landing-preview-tabs"><b>All</b><span>Favorites</span><span>Groups</span></div>
      <div className="landing-preview-chat"><i>N</i><span><b>Niranjan</b><small>Thanks, talk soon!</small></span><small>2m</small></div>
      <div className="landing-preview-chat"><i>H</i><span><b>Haritha</b><small>Voice call · 12 min</small></span><small>12m</small></div>
      <div className="landing-preview-chat"><i>V</i><span><b>Vish</b><small>See you there 👋</small></span><small>1h</small></div>
      <div className="landing-phone-nav"><span>●<small>Chats</small></span><span>☎<small>Calls</small></span><span>◉<small>Calendar</small></span><span>☺<small>Profile</small></span></div>
    </div>
    <div className="landing-preview-float"><i>H</i><span><b>Haritha</b><small>Online now</small></span><strong>✦</strong></div>
  </div>
}

export default function LandingPage({ onSignIn, onGetStarted }) {
  return <main className="mainstream-landing">
    <header className="landing-nav">
      <a className="landing-brand" href="#home"><img src="/mainstream-mark.svg" alt="" /><span>Mainstream<small>your little universe</small></span></a>
      <nav aria-label="Main navigation"><a href="#home">Home</a><a href="#about">About</a><a href="#download">Download</a><a href="#contact">Contact</a></nav>
      <div className="landing-auth-buttons"><button className="landing-signin" onClick={onSignIn}>Sign in</button><button className="landing-signup" onClick={onGetStarted}>Sign up</button></div>
    </header>

    <section className="landing-hero" id="home">
      <div className="landing-hero-copy"><span className="landing-kicker">YOUR PEOPLE. YOUR SPACE.</span><span className="landing-sparkle" aria-hidden="true">✦</span>
        <h1>Good conversations<br />make <em>everything</em> better.</h1>
        <p>Catch up with friends, bring your group together, and make plans in one comfortable space.</p>
        <div className="landing-hero-actions"><button onClick={onGetStarted}>Get started <span>↗</span></button><a href="#download">Explore downloads ↓</a></div>
        <div className="landing-proof"><span><b>Private circles</b><small>Chats and groups for your people</small></span><span><b>All in one place</b><small>Messages, calls, and shared plans</small></span></div>
      </div>
      <AppPreview />
      <div className="landing-wave" aria-hidden="true" />
    </section>

    <section className="landing-about" id="about"><div className="landing-section-heading"><span className="landing-kicker">A LITTLE CORNER JUST FOR YOU</span><h2>Stay close, wherever life takes you.</h2><p>Mainstream gives your conversations and plans room to feel natural.</p></div>
      <div className="landing-feature-grid"><article><i>♡</i><h3>One-to-one chats</h3><p>Keep up with your friends through messages, photos, voice notes, and calls.</p></article><article><i>✳</i><h3>Your groups</h3><p>Create a group, invite your circle, and share conversations and calls together.</p></article><article><i>▦</i><h3>Plans together</h3><p>Keep a shared calendar for the moments you want to make time for.</p></article></div>
    </section>

    <section className="landing-download" id="download"><span className="landing-kicker">TAKE MAINSTREAM WITH YOU</span><h2>Choose your way to connect.</h2><p>Install Mainstream on Android or Windows. Sign in with your account to get started.</p>
      <div className="landing-download-grid"><article><span>◉</span><div><h3>Android app</h3><p>Install the latest Mainstream APK.</p></div><a href={androidDownloadUrl}>Get Android app ↗</a></article><article><span>▣</span><div><h3>Windows desktop</h3><p>Get the installable Mainstream desktop app.</p></div><a href={desktopDownloadUrl}>Get Windows app ↗</a></article></div>
      <a className="landing-all-releases" href={releasesUrl} target="_blank" rel="noreferrer">See all Mainstream downloads</a>
    </section>

    <footer className="landing-footer" id="contact"><a className="landing-brand" href="#home"><img src="/mainstream-mark.svg" alt="" /><span>Mainstream<small>your little universe</small></span></a><p>Made for the people who make your day.</p><a href="mailto:Poojitdev@gmail.com">Contact · Poojitdev@gmail.com</a><small>© {new Date().getFullYear()} Mainstream</small></footer>
  </main>
}
