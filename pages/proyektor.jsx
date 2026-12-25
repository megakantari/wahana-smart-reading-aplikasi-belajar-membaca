import React from 'react'; import { Route, Routes } from 'react-router-dom'; import { boot } from './boot.jsx'; import { ProjectorPage } from '../client/src/tutor/Tutor.jsx';
boot({ roles:['tutor'], router:1, view:() => <Routes><Route path="/tutor/proyektor/:id" element={<ProjectorPage />} /></Routes> });
