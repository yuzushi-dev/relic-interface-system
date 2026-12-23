/** Entry of js/ris-elements.js. */
import { RisCharts } from '../charts.js';
import { defineRisElements } from '../elements.js';

Object.assign(window, { RisCharts });
defineRisElements();
