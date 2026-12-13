// Control points use the Course A diagram rotated clockwise, before scaling.
// The pen strokes overlap at junctions. Keep each visit in driving order.
import { grounds } from './grounds.js';

const start = [[124,587],[123,549],[124,524],[130,505],[142,492],[160,481],[180,476],[205,475],[245,475]];
const obstacle = [[950,463],[975,463],[992,466],[1010,474],[1028,477],[1048,477],[1067,470],[1085,465],[1165,465]];
const eastInner = [[1185,467],[1205,473],[1222,485],[1236,502],[1247,526],[1252,548],[1255,600],[1259,681],[1258,703],[1253,719],[1244,731],[1230,741],[1210,746]];
const eastOuter = [[1186,462],[1207,468],[1227,478],[1244,495],[1258,516],[1267,540],[1272,577],[1278,700],[1282,839],[1281,859],[1277,886],[1268,909],[1252,934],[1234,953],[1212,968],[1187,980],[1152,987],[1125,989]];
const home = [[827,988],[570,991],[277,994],[211,994],[191,991],[171,982],[157,968],[147,949],[142,929],[139,898],[134,806],[128,681],[125,622],[124,598]];
const rise = [[959,919],[959,889],[954,795],[949,711],[946,636],[941,556]];
const westMiddle = [[552,741],[426,743],[302,743],[271,742],[249,739],[231,732],[217,722],[207,708],[201,690],[201,663],[202,578],[203,549],[208,524],[217,503],[230,491],[247,483],[269,479],[289,479]];
const westMiddleBC = [[552,741],[426,743],[310,744],[282,742],[266,738],[251,733],[237,725],[223,713],[215,700],[209,681],[207,660],[205,589],[205,559],[207,538],[214,515],[224,499],[240,489],[259,483],[286,481]];
const westRail = [[527,481],[545,480],[560,475],[576,461],[601,444],[622,435],[644,433],[751,431],[776,431],[887,429],[915,430],[933,434],[946,442],[960,453],[974,460],[991,463],[1008,464],[1033,468],[1055,468],[1077,463],[1102,461],[1166,460]];
const crankA = [[553,754],[451,754],[387,756],[369,757],[361,761],[357,768],[357,786],[360,794],[367,798],[390,799],[402,801],[408,808],[410,823],[414,837],[421,844],[433,846],[493,846],[513,848]];
const bendA = [[522,854],[529,865],[533,879],[533,888],[529,899],[523,905],[514,909],[505,909],[497,906],[488,900],[480,898],[474,899],[467,903],[461,909],[459,918],[459,933],[461,940],[467,944],[480,945],[539,947]];
const signalRight = [[630,613],[634,667],[634,683],[631,699],[623,715],[613,726],[600,734],[578,741]];
const returnToHill = [[697,946],[874,944],[922,943],[939,939],[950,933],[956,925]];

const courses = {
  A: [
    ['Departure bay',start],
    ['Turn right into the grounds',[[320,477],[499,475],[570,475],[592,477],[606,482],[617,492],[625,510],[628,553],[632,624],[635,677],[635,692],[632,712],[624,728],[610,742],[593,750],[571,753]]],
    ['Enter the crank',crankA],
    ['Follow the S-bend',bendA],
    ['Approach the hill',returnToHill],
    ['Climb the hill',rise],
    ['Turn left toward the railway crossing',[[937,493],[935,477],[932,465],[926,452],[916,444],[905,441],[854,441],[780,443],[753,443],[662,445],[646,446],[636,450],[629,457],[622,469],[617,485],[616,504]]],
    ['Return to the central junction',[[621,530],[626,550],[628,570],...signalRight]],
    ['Follow the inner loop',westMiddle],
    ['Pass the obstacle',[[374,471],[502,469],[596,467],[693,465],[871,463],[948,462],...obstacle.slice(1)]],
    ['Drive the outer loop',eastOuter],
    ['Return to the bay',home],
  ],
  B: [
    ['Departure bay',start],
    ['Pass the obstacle',[[390,474],[547,471],[625,469],[816,465],...obstacle]],
    ['Turn right at the far junction',eastInner],
    ['Turn left past the central junction',[[1083,746],[942,749],[760,751],[702,751],[688,755],[677,764],[669,778],[667,798],[669,888],[671,908],[677,924],[687,935],[701,942],[716,944],[730,944],[899,941],[932,940],[946,935],[955,926]]],
    ['Climb the hill',rise],
    ['Turn left onto the inner loop',[[940,544],[936,532],[929,522],[920,517],[906,514],[872,513],[685,516],[421,520],[299,522],[271,524],[257,529],[246,538],[238,550],[233,566],[232,585],[236,635],[245,766],[249,855],[254,882],[260,904],[268,923],[279,935],[296,943],[318,948],[341,950]]],
    ['Enter the lower crank',[[352,947],[359,941],[364,933],[365,921],[366,912],[370,905],[377,902],[398,901],[406,899],[411,894],[413,882],[413,861],[417,850],[425,845],[440,843],[497,843],[516,841]]],
    ['Follow the upper S-bend',[[522,837],[525,831],[526,816],[524,804],[518,797],[510,793],[501,793],[493,795],[486,800],[477,802],[469,801],[460,797],[455,790],[452,780],[452,764],[449,752],[444,746],[435,743],[421,743]]],
    ['Follow the inner loop to the crossing',westMiddleBC.slice(2)],
    ['Cross the railway',westRail],
    ['Drive the outer loop',eastOuter],
    ['Return to the bay',home],
  ],
  C: [
    ['Departure bay',start],
    ['Pass the obstacle',[[390,474],[547,471],[625,469],[816,465],...obstacle]],
    ['Turn right at the far junction',eastInner],
    ['Continue through the central junction',[[1070,745],[945,747],[787,749],[697,751],[575,754]]],
    ['Enter the crank',crankA],
    ['Follow the S-bend',bendA],
    ['Approach the hill',returnToHill],
    ['Climb the hill',rise],
    ['Turn left toward the central junction',[[937,543],[934,530],[927,521],[917,516],[899,513],[753,513],[674,516],[653,519],[640,525],[633,533],[628,546],[627,562],...signalRight]],
    ['Follow the inner loop',westMiddleBC],
    ['Cross the railway',westRail],
    ['Drive the outer loop',eastOuter],
    ['Return to the bay',home],
  ],
};

// Subdivide without smoothing across adjacent lanes or reversing at overlaps.
function route(id, sections) {
  const points = [];
  const cues = [];
  for (const [label, controls] of sections) {
    const cue = { label, index: points.length };
    let first = true;
    for (const [px, py] of controls) {
      const target = [px * grounds.scale, py * grounds.scale];
      const from = points.at(-1);
      if (from) {
        const dx = target[0] - from[0];
        const dz = target[1] - from[1];
        const steps = Math.ceil(Math.hypot(dx, dz) / 1.5);
        for (let i = 1; i < steps; i++) {
          points.push([from[0] + dx * i / steps, from[1] + dz * i / steps]);
        }
      }
      points.push(target);
      if (first) {
        cue.index = points.length - 1;
        first = false;
      }
    }
    cues.push(cue);
  }
  cues.push({ label: 'Finish at the bay', index: points.length - 1 });
  return { id, points, cues };
}

export const routes = Object.entries(courses).map(([id, sections]) => route(id, sections));
