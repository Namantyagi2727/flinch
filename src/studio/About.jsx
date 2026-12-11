import React from "react";
import "./research.css";

const STUDIES = [
  ["Researchers tracked viewers' eyes and facial expressions while they watched online video ads, and recorded when they skipped. Joy and surprise on the face, and how concentrated attention was, were tied to whether people kept watching.", "Teixeira, Wedel and Pieters, \"Emotion-Induced Engagement in Internet Video Advertisements,\" Journal of Marketing Research, 2012.", "https://research.tilburguniversity.edu/en/publications/emotion-induced-engagement-in-internet-video-ads/"],
  ["Using ordinary webcams over the internet, researchers collected more than 12,000 facial responses from 1,223 people to 170 ads. Facial responses alone predicted whether people liked an ad, and predicted a change in purchase intent less strongly.", "McDuff, El Kaliouby, Cohn and Picard, \"Predicting Ad Liking and Purchase Intent,\" IEEE Transactions on Affective Computing, 2015.", "https://www.media.mit.edu/publications/predicting-ad-liking-and-purchase-intent-large-scale-analysis-of-facial-responses-to-ads/"],
  ["A study comparing six ways of testing TV ads, including eye tracking, biometrics and brain imaging, found that body-and-brain measures explained real market response beyond what surveys captured. Brain imaging added the most.", "Venkatraman and colleagues, \"Predicting Advertising Success Beyond Traditional Measures,\" Journal of Marketing Research, 2015.", "https://stanford.edu/~knutson/nfc/venkatraman15.pdf"],
  ["Pulse can be estimated from video of a face using an ordinary camera.", "van der Kooij and Naber, \"An open-source remote heart rate imaging method,\" Behavior Research Methods, 2019.", "https://link.springer.com/article/10.3758%2Fs13428-019-01256-8"],
];

export default function About() {
  return (
    <div className="rr-about">
      <div className="rr-panel">
        <h2 className="rr-title">The science behind the Audience Attention Score</h2>
        <p className="rr-sub">Called the Neuro-Engagement Score in the study spec. Experimental: a simple starting formula from camera signals, not a validated measure.</p>
        <p style={{ margin: "0.5rem 0" }}>Flinch measures two things that peer-reviewed research has linked to how well video ads work: where attention goes, and how the face responds.</p>
        <table className="t rr-table">
          <thead><tr><th>Finding</th><th>Study</th></tr></thead>
          <tbody>{STUDIES.map(([finding, cite, url]) => <tr key={url}><td>{finding}</td><td>{cite} <a href={url} target="_blank" rel="noreferrer">Link</a></td></tr>)}</tbody>
        </table>
      </div>
      <div className="rr-two">
        <div className="rr-panel">
          <h3 className="rr-h">How the score is calculated</h3>
          <p style={{ margin: "0.4rem 0" }}>Per tester, per second, 0 to 100:</p>
          <ul>
            <li>0 if the ad was swiped away or no face is in view</li>
            <li>otherwise 50 if looking at the screen, plus up to 30 for expression change, plus up to 20 for a steady head</li>
          </ul>
          <p style={{ margin: "0.4rem 0" }}><b>Per format, per second:</b> the average across testers.</p>
          <p style={{ margin: "0.4rem 0" }}><b>Flinch moment:</b> a second where the average moves 15 points or more from the previous second, up or down, or where 30% or more of testers look away or swipe.</p>
          <p style={{ margin: "0.4rem 0" }}><b>Format score:</b> average engagement across the 6 seconds, multiplied by the share of testers who watched to the end.</p>
        </div>
        <div className="rr-panel">
          <h3 className="rr-h">What Flinch does not claim</h3>
          <ul>
            <li>It measures attention and facial response from the camera. It does not read the brain. The third study above found brain imaging was the strongest predictor, and Flinch does not use brain imaging.</li>
            <li>The score is a simple starting formula. A small test cannot prove an ad will sell more.</li>
            <li>The format library is a starting set written by the team. It is not yet a trained model; every test adds reaction data a future model could learn from.</li>
            <li>No pulse or heart rate is measured today. The smartwatch tier is designed, not built.</li>
            <li>No video, image or name is stored. The camera is read on the tester's phone and only numbers are sent.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
