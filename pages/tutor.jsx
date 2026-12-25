import React from 'react'; import { Route, Routes } from 'react-router-dom'; import { boot } from './boot.jsx'; import Tutor from '../client/src/tutor/Tutor.jsx';
boot({ roles:['tutor'], router:1, view:p => <Routes><Route path="/tutor/*" element={<Tutor {...p} />} /></Routes> });
